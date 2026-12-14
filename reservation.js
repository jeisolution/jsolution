const byReservationId = (id) => document.getElementById(id);
const reservationForm = byReservationId("reservation-form");
const checkForm = byReservationId("reservation-check-form");
const loginForm = byReservationId("admin-login");
const statusLabels = { r: "예약중", c: "예약취소", u: "예약사용완료" };
const koreaDateTime = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit"
});

let firebaseConnection;
function connectFirebase() {
  if (!firebaseConnection) {
    const sdk = "https://www.gstatic.com/firebasejs/12.0.0";
    firebaseConnection = Promise.all([
      import(sdk + "/firebase-app.js"),
      import(sdk + "/firebase-firestore.js"),
      loginForm ? import(sdk + "/firebase-auth.js") : null
    ]).then(([appSdk, store, authSdk]) => {
      const app = appSdk.initializeApp(firebaseConfig);
      return { store, db: store.getFirestore(app), authSdk, auth: authSdk?.getAuth(app) };
    }).catch((error) => {
      firebaseConnection = undefined;
      throw error;
    });
  }
  return firebaseConnection;
}

if (reservationForm) {
  const dateInput = reservationForm.elements.r_date;
  const message = byReservationId("reservation-message");
  const submit = reservationForm.querySelector('button[type="submit"]');
  function refreshMinimum() {
    dateInput.min = koreaDateTime.format(new Date()).replace(" ", "T");
  }
  refreshMinimum();
  dateInput.addEventListener("focus", refreshMinimum);

  reservationForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    const fields = new FormData(reservationForm);
    const name = String(fields.get("r_name")).trim();
    const date = new Date(fields.get("r_date") + "+09:00");
    const phone = String(fields.get("r_tel")).replace(/[ ()-]/g, "");
    const count = Number(fields.get("r_number"));
    if (!name || !/^\d{8,15}$/.test(phone) || !Number.isSafeInteger(count) || count < 1) {
      message.textContent = "성명, 방문인원수, 연락처를 확인해 주세요.";
      return;
    }
    if (!Number.isFinite(date.getTime()) || date <= new Date()) {
      message.textContent = "현재 시간 이후의 방문 일시를 선택해 주세요.";
      refreshMinimum();
      return;
    }

    submit.disabled = true;
    message.textContent = "예약을 접수하고 있습니다.";
    try {
      const { store, db } = await connectFirebase();
      const ref = store.doc(store.collection(db, "reservation"));
      const summaryRef = store.doc(db, "reservation_confirmation", ref.id);
      const visit = store.Timestamp.fromDate(date);
      const batch = store.writeBatch(db);
      batch.set(ref, {
        idx: ref.id,
        r_name: name,
        r_date: visit,
        rs_date: store.serverTimestamp(),
        r_number: count,
        r_tel: phone,
        r_status: "r",
        r_content: String(fields.get("r_content")).trim()
      });
      batch.set(summaryRef, { r_date: visit, r_number: count });
      await batch.commit();
      reservationForm.reset();
      refreshMinimum();
      message.textContent = `예약 신청이 접수되었습니다. 예약번호는 ${ref.id}입니다.`;
      checkForm.elements.idx.value = ref.id;
      window.location.hash = "reservation-check";
      byReservationId("reservation-check-title").focus();
      checkForm.requestSubmit();
    } catch {
      message.textContent = "예약 신청을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.";
    } finally {
      submit.disabled = false;
    }
  });
}

if (checkForm) {
  const input = checkForm.elements.idx;
  const result = byReservationId("reservation-check-result");
  const message = byReservationId("reservation-check-message");
  let lookup = 0;
  input.addEventListener("input", () => {
    lookup += 1;
    result.hidden = true;
    message.textContent = "";
  });
  checkForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const id = input.value.trim();
    const currentLookup = ++lookup;
    result.hidden = true;
    message.textContent = "예약을 조회하고 있습니다.";
    try {
      const { store, db } = await connectFirebase();
      const snapshot = await store.getDocFromServer(store.doc(db, "reservation_confirmation", id));
      if (currentLookup !== lookup) return;
      if (!snapshot.exists()) {
        message.textContent = "예약을 찾을 수 없습니다. 예약번호를 확인해 주세요.";
        return;
      }
      const data = snapshot.data();
      byReservationId("checked-idx").textContent = id;
      byReservationId("checked-date").textContent = koreaDateTime.format(data.r_date.toDate());
      byReservationId("checked-count").textContent = `${data.r_number}명`;
      result.hidden = false;
      message.textContent = "예약 신청 내역을 확인했습니다. 다시 조회하려면 예약번호를 보관해 주세요.";
    } catch {
      if (currentLookup === lookup) message.textContent = "예약을 조회하지 못했습니다. 잠시 후 다시 시도해 주세요.";
    }
  });
}

if (loginForm) {
  const panel = byReservationId("admin-panel");
  const message = byReservationId("admin-message");
  const filters = byReservationId("admin-filters");
  const rows = byReservationId("admin-rows");
  const submit = loginForm.querySelector('button[type="submit"]');
  let reservations = [];
  let stopListening;
  let session = 0;

  function formatTime(value) {
    return value?.toDate ? koreaDateTime.format(value.toDate()) : "";
  }

  function renderReservations() {
    const { search, field, from, to, status, sort } = Object.fromEntries(new FormData(filters));
    const term = search.trim().toLowerCase();
    const digits = term.replace(/[ ()-]/g, "");
    const matches = reservations.filter((item) => {
      const day = formatTime(item[field]).slice(0, 10);
      const searchableMatch = [item.idx, item.r_name, item.r_tel].some(
        (value) => String(value ?? "").toLowerCase().includes(term)
      );
      const phoneMatch = /^\d+$/.test(digits) && String(item.r_tel ?? "").includes(digits);
      return (searchableMatch || phoneMatch) && (!status || item.r_status === status)
        && (!from || day >= from) && (!to || day <= to);
    });
    matches.sort((a, b) => {
      const difference = (a[field]?.toMillis() ?? 0) - (b[field]?.toMillis() ?? 0);
      return sort === "asc" ? difference : -difference;
    });
    const batch = document.createDocumentFragment();
    for (const item of matches) {
      const row = document.createElement("tr");
      for (const value of [item.idx, item.r_name, formatTime(item.r_date), formatTime(item.rs_date),
        item.r_number, item.r_tel, statusLabels[item.r_status], item.r_content]) {
        const cell = document.createElement("td");
        cell.textContent = value ?? "";
        row.append(cell);
      }
      batch.append(row);
    }
    rows.replaceChildren(batch);
    byReservationId("admin-count").textContent = `${matches.length}건 / 전체 ${reservations.length}건`;
  }

  filters.addEventListener("submit", (event) => event.preventDefault());
  filters.addEventListener("input", renderReservations);
  filters.addEventListener("reset", () => requestAnimationFrame(renderReservations));

  function clearAdmin() {
    stopListening?.();
    stopListening = undefined;
    reservations = [];
    rows.replaceChildren();
    panel.hidden = true;
    loginForm.hidden = false;
  }

  let adminConnection;
  async function initializeAdmin() {
    const connection = await connectFirebase();
    const { authSdk, auth, store, db } = connection;
    await authSdk.setPersistence(auth, authSdk.browserSessionPersistence);
    authSdk.onAuthStateChanged(auth, async (user) => {
      const currentSession = ++session;
      clearAdmin();
      if (!user) return;
      try {
        const role = await store.getDocFromServer(store.doc(db, "admins", user.uid));
        if (currentSession !== session) return;
        if (!role.exists()) {
          await authSdk.signOut(auth);
          message.textContent = "관리자 권한이 없는 계정입니다.";
          return;
        }
        stopListening = store.onSnapshot(store.collection(db, "reservation"), { includeMetadataChanges: true }, (snapshot) => {
          if (currentSession !== session || snapshot.metadata.fromCache) return;
          reservations = snapshot.docs.map((doc) => ({ ...doc.data(), idx: doc.id }));
          renderReservations();
          loginForm.hidden = true;
          panel.hidden = false;
          message.textContent = "";
        }, async () => {
          if (currentSession !== session) return;
          clearAdmin();
          message.textContent = "예약 내역을 읽을 수 없습니다. 관리자 권한과 데이터베이스 설정을 확인해 주세요.";
          await authSdk.signOut(auth).catch(() => {});
        });
      } catch {
        if (currentSession !== session) return;
        message.textContent = "관리자 권한을 확인할 수 없습니다.";
        await authSdk.signOut(auth).catch(() => {});
      }
    });
    return connection;
  }

  function getAdminConnection() {
    adminConnection ??= initializeAdmin().catch((error) => {
      adminConnection = undefined;
      throw error;
    });
    return adminConnection;
  }

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    submit.disabled = true;
    const { email, password } = loginForm.elements;
    message.textContent = "관리자 계정을 확인하고 있습니다.";
    try {
      const { authSdk, auth } = await getAdminConnection();
      await authSdk.signInWithEmailAndPassword(auth, email.value.trim(), password.value);
    } catch (error) {
      message.textContent = error.code === "auth/network-request-failed" || !error.code
        ? "Firebase에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요."
        : "로그인에 실패했습니다. 이메일과 비밀번호를 확인해 주세요.";
    } finally {
      password.value = "";
      submit.disabled = false;
    }
  });

  byReservationId("admin-logout").addEventListener("click", async () => {
    const { authSdk, auth } = await getAdminConnection();
    try {
      await authSdk.signOut(auth);
      message.textContent = "로그아웃했습니다.";
    } catch {
      message.textContent = "로그아웃에 실패했습니다. 다시 시도해 주세요.";
    }
  });

  getAdminConnection().catch(() => {
    message.textContent = "Firebase에 연결하지 못했습니다.";
  });
}
