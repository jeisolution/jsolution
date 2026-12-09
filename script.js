// 실제 매장 정보가 준비되면 아래 항목을 입력하세요.
const restaurant = {
  address: "",
  phone: "",
  links: {
    naverBooking: "",
    catchTable: "",
    groupInquiry: "",
    naverPlace: "",
    kakaoMap: "",
    instagram: ""
  },
  // 주류의 name은 필수, price는 선택입니다.
  drinks: [],
  // 각 사진에 src(파일 경로나 URL), caption을 입력하세요.
  photos: [],
  // 공개 가능한 실제 후기의 quote, source를 입력하세요.
  reviews: [],
  // 오픈·리뷰 이벤트 진행 시 title, summary, details를 입력하세요.
  event: null
};

const byId = (id) => document.getElementById(id);

for (const drink of restaurant.drinks) {
  const item = document.createElement("li");
  item.className = "card";
  item.dataset.category = "drinks";
  item.textContent = drink.price ? `${drink.name} · ${drink.price}` : drink.name;
  byId("menu-items").append(item);
}

const filters = document.querySelectorAll("[data-filter]");
const menuItems = document.querySelectorAll("[data-category]");
for (const button of filters) {
  button.addEventListener("click", () => {
    const category = button.dataset.filter;
    for (const filter of filters) {
      filter.setAttribute("aria-pressed", String(filter === button));
    }
    let visibleCount = 0;
    for (const item of menuItems) {
      item.hidden = category !== "all" && item.dataset.category !== category;
      if (!item.hidden) visibleCount += 1;
    }
    byId("menu-status").textContent = visibleCount
      ? `메뉴 ${visibleCount}개 · 자세한 가격은 매장에서 확인해 주세요.`
      : "등록된 주류 메뉴가 없습니다. 매장에서 확인해 주세요.";
  });
}

if (restaurant.address) byId("address").textContent = restaurant.address;
const digits = restaurant.phone.replace(/\D/g, "");
const phone = /^[1-9]\d{7,10}$/.test(digits.replace(/^0/, "")) ? `tel:${digits}` : "";
for (const link of document.querySelectorAll("[data-link]")) {
  const key = link.dataset.link;
  const url = key === "phone" ? phone : restaurant.links[key];
  if (!url || (key !== "phone" && !/^https?:\/\/[^\s]+$/i.test(url))) continue;
  link.href = url;
  link.hidden = false;
}
byId("station-map").hidden = !document.querySelector('[data-link="kakaoMap"]').hidden;
byId("booking-empty").hidden = Boolean(byId("booking").querySelector("a[href]"));

const gallery = byId("gallery");
for (const photo of restaurant.photos) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "card";
  const thumbnail = document.createElement("img");
  thumbnail.src = photo.src;
  thumbnail.loading = "lazy";
  thumbnail.alt = "";
  const caption = document.createElement("span");
  caption.textContent = photo.caption;
  button.append(thumbnail, caption);
  button.addEventListener("click", () => {
    const image = byId("gallery-image");
    image.src = photo.src;
    image.alt = photo.caption;
    byId("gallery-caption").textContent = photo.caption;
    byId("gallery-dialog").showModal();
  });
  gallery.append(button);
}
byId("gallery-empty").hidden = gallery.childElementCount > 0;

const reviewList = byId("review-list");
for (const review of restaurant.reviews) {
  const card = document.createElement("article");
  card.className = "card";
  const quote = document.createElement("p");
  quote.textContent = review.quote;
  const source = document.createElement("small");
  source.textContent = review.source;
  card.append(quote, source);
  reviewList.append(card);
}
byId("reviews-empty").hidden = reviewList.childElementCount > 0;

if (restaurant.event) {
  const { title, summary, details } = restaurant.event;
  byId("event-title").textContent = title;
  byId("event-summary").textContent = summary;
  byId("event-dialog-title").textContent = title;
  byId("event-details").textContent = details;
  byId("event-banner").hidden = false;
  byId("event-open").addEventListener("click", () => byId("event-dialog").showModal());
}
