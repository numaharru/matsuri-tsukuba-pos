"use strict";

const PRODUCTS = [
  { id: "yakitori", name: "焼き鳥セット", price: 1000, target: 250, icon: "🍗" },
  { id: "karaage", name: "唐揚げ", price: 500, target: 175, icon: "🥡" },
  { id: "potato", name: "ポテト", price: 400, target: 175, icon: "🍟" },
  { id: "kakigori", name: "かき氷", price: 300, target: 300, icon: "🍧" },
  { id: "beer", name: "ビール", price: 500, target: 250, icon: "🍺" },
  { id: "highball", name: "ハイボール・酎ハイ", price: 400, target: 225, icon: "🥃" },
  { id: "tequila", name: "テキーラ", price: 500, target: 50, icon: "🍋" },
  { id: "softdrink", name: "ソフトドリンク", price: 300, target: 50, icon: "🥤" }
];

const FIREBASE_CONFIG = {
  apiKey: "AIzaSyB5o5L-iMPpja24HFGdG3ucGWCtKpviY0I",
  authDomain: "matsuri-tsukuba-pos.firebaseapp.com",
  projectId: "matsuri-tsukuba-pos",
  storageBucket: "matsuri-tsukuba-pos.firebasestorage.app",
  messagingSenderId: "920341799794",
  appId: "1:920341799794:web:e72023730704f5066c33eb"
};

const EVENT_ID = "matsuri-tsukuba-2026";
const DAILY_TARGET = PRODUCTS.reduce((sum, product) => sum + product.price * product.target, 0);
const DEVICE_ID_KEY = "matsuriTsukubaPos.deviceId";
const DEVICE_CODE_KEY = "matsuriTsukubaPos.deviceCode";

let cart = {};
let sales = [];
let paymentMethod = "現金";
let toastTimer;
let salesRef = null;
let syncState = "starting";

const yen = (value) => `¥${Number(value || 0).toLocaleString("ja-JP")}`;
const el = (id) => document.getElementById(id);

function todayKey() {
  const formatter = new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  });
  const parts = Object.fromEntries(formatter.formatToParts(new Date()).map((part) => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function getDeviceId() {
  let id = localStorage.getItem(DEVICE_ID_KEY);
  if (!id) {
    id = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    localStorage.setItem(DEVICE_ID_KEY, id);
  }
  return id;
}

function getDeviceCode() {
  let code = localStorage.getItem(DEVICE_CODE_KEY);
  if (!code) {
    code = Math.random().toString(36).slice(2, 5).toUpperCase();
    localStorage.setItem(DEVICE_CODE_KEY, code);
  }
  return code;
}

function nextOrderNumber() {
  const key = `matsuriTsukubaPos.counter.${todayKey()}`;
  const next = Number(localStorage.getItem(key) || 0) + 1;
  localStorage.setItem(key, String(next));
  return `${getDeviceCode()}-${String(next).padStart(3, "0")}`;
}

function cartQuantity() {
  return Object.values(cart).reduce((sum, qty) => sum + qty, 0);
}

function cartTotal() {
  return PRODUCTS.reduce((sum, product) => sum + product.price * (cart[product.id] || 0), 0);
}

function currentDaySales() {
  return sales.filter((sale) => sale.businessDate === todayKey());
}

function showToast(message) {
  const toast = el("toast");
  toast.textContent = message;
  toast.classList.add("show");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove("show"), 2400);
}

function renderProducts() {
  el("productGrid").innerHTML = PRODUCTS.map((product) => {
    const count = cart[product.id] || 0;
    return `
      <button class="product-button" type="button" data-product="${product.id}" aria-label="${product.name}を追加 ${yen(product.price)}">
        ${count ? `<span class="product-cart-count">${count}</span>` : ""}
        <span class="product-icon" aria-hidden="true">${product.icon}</span>
        <span class="product-name">${product.name}</span>
        <span class="product-price">${yen(product.price)}</span>
        <span class="product-add" aria-hidden="true">＋</span>
      </button>`;
  }).join("");
}

function updateCart(productId, delta) {
  const next = Math.max(0, (cart[productId] || 0) + delta);
  if (next === 0) delete cart[productId];
  else cart[productId] = next;
  renderRegister();
}

function renderRegister() {
  renderProducts();
  const items = PRODUCTS.filter((product) => cart[product.id]);
  el("cartEmpty").hidden = items.length > 0;
  el("cartItems").innerHTML = items.map((product) => `
    <div class="cart-row">
      <div>
        <div class="cart-row-name">${product.name}</div>
        <div class="cart-row-price">${yen(product.price * cart[product.id])}</div>
      </div>
      <div class="quantity-control" aria-label="${product.name}の数量">
        <button type="button" data-quantity="-1" data-product="${product.id}" aria-label="1つ減らす">−</button>
        <span>${cart[product.id]}</span>
        <button type="button" data-quantity="1" data-product="${product.id}" aria-label="1つ増やす">＋</button>
      </div>
    </div>`).join("");
  el("cartCount").textContent = `${cartQuantity()}点`;
  el("cartTotal").textContent = yen(cartTotal());
  el("openCheckout").disabled = items.length === 0 || !salesRef;
}

function setPayment(method) {
  paymentMethod = method;
  document.querySelectorAll(".payment-button").forEach((button) => {
    button.classList.toggle("active", button.dataset.payment === method);
  });
  el("cashArea").classList.toggle("hidden", method !== "現金");
  el("checkoutError").textContent = "";
}

function updateChange() {
  const total = cartTotal();
  const received = Number(el("receivedAmount").value || 0);
  const change = received - total;
  const display = el("changeDisplay");
  display.className = "change-display";
  if (!el("receivedAmount").value) display.classList.add("neutral");
  else if (change < 0) display.classList.add("short");
  display.querySelector("span").textContent = change < 0 ? "不足" : "お釣り";
  display.querySelector("strong").textContent = yen(Math.abs(change));
}

function openCheckout() {
  const total = cartTotal();
  if (!total || !salesRef) return;
  paymentMethod = "現金";
  el("checkoutTotal").textContent = yen(total);
  el("receivedAmount").value = "";
  el("checkoutError").textContent = "";
  setPayment("現金");
  updateChange();
  el("checkoutDialog").showModal();
}

function completeSale() {
  const total = cartTotal();
  if (!total || !salesRef) return;
  const received = paymentMethod === "現金" ? Number(el("receivedAmount").value || 0) : total;
  if (paymentMethod === "現金" && received < total) {
    el("checkoutError").textContent = "お預かり金額が不足しています";
    return;
  }

  const orderNumber = nextOrderNumber();
  const items = PRODUCTS.filter((product) => cart[product.id]).map((product) => ({
    id: product.id,
    name: product.name,
    price: product.price,
    quantity: cart[product.id]
  }));
  const id = `${getDeviceId()}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const sale = {
    orderNumber,
    businessDate: todayKey(),
    createdAt: new Date().toISOString(),
    deviceId: getDeviceId(),
    deviceCode: getDeviceCode(),
    items,
    total,
    payment: paymentMethod,
    received,
    change: received - total,
    voidedAt: null
  };

  salesRef.doc(id).set(sale).catch(() => showToast("会計の同期に失敗しました。通信を確認してください"));
  cart = {};
  el("checkoutDialog").close();
  renderRegister();
  showToast(navigator.onLine ? `注文 #${orderNumber}　会計完了` : `注文 #${orderNumber}　端末に保存しました`);
}

function activeSales() {
  return currentDaySales().filter((sale) => !sale.voidedAt);
}

function productSoldCount(productId) {
  return activeSales().reduce((sum, sale) => {
    const item = sale.items.find((entry) => entry.id === productId);
    return sum + (item ? item.quantity : 0);
  }, 0);
}

function renderProgress() {
  const validSales = activeSales();
  const total = validSales.reduce((sum, sale) => sum + sale.total, 0);
  const items = validSales.reduce((sum, sale) => sum + sale.items.reduce((count, item) => count + item.quantity, 0), 0);
  const percent = DAILY_TARGET ? Math.round((total / DAILY_TARGET) * 100) : 0;
  el("salesTotal").textContent = yen(total);
  el("salesTargetLabel").textContent = `目標 ${yen(DAILY_TARGET)}`;
  el("transactionCount").textContent = `${validSales.length}件`;
  el("itemCount").textContent = `販売 ${items}点`;
  el("overallPercent").textContent = `${percent}%`;
  el("overallBar").style.width = `${Math.min(percent, 100)}%`;
  el("remainingSales").textContent = total >= DAILY_TARGET ? `目標達成 ＋${yen(total - DAILY_TARGET)}` : `目標まで ${yen(DAILY_TARGET - total)}`;

  el("productProgress").innerHTML = PRODUCTS.map((product) => {
    const sold = productSoldCount(product.id);
    const productPercent = Math.round((sold / product.target) * 100);
    return `
      <article class="product-progress-card ${sold >= product.target ? "goal-reached" : ""}">
        <div class="product-progress-top">
          <span class="product-progress-name">${product.icon} ${product.name}</span>
          <span class="product-progress-value"><strong>${sold}</strong> / ${product.target}　${productPercent}%</span>
        </div>
        <div class="progress-track"><div class="progress-bar" style="width:${Math.min(productPercent, 100)}%"></div></div>
      </article>`;
  }).join("");
}

function formatDate(iso) {
  return new Intl.DateTimeFormat("ja-JP", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

function renderHistory() {
  const daySales = currentDaySales();
  el("historyEmpty").hidden = daySales.length > 0;
  el("historyList").innerHTML = daySales.map((sale) => `
    <article class="history-card" style="${sale.voidedAt ? "opacity:.48" : ""}">
      <div class="history-top">
        <span class="history-order">注文 #${sale.orderNumber}${sale.voidedAt ? "（取消済）" : ""}</span>
        <span class="history-total">${yen(sale.total)}</span>
      </div>
      <div class="history-meta">${formatDate(sale.createdAt)} ・ ${sale.payment} ・ 端末${sale.deviceCode || "---"}</div>
      <div class="history-items">${sale.items.map((item) => `${item.name} × ${item.quantity}`).join("<br>")}</div>
      ${sale.voidedAt ? "" : `<button class="void-button" type="button" data-void="${sale.id}">この会計を取り消す</button>`}
    </article>`).join("");
}

function voidSale(id) {
  const sale = sales.find((entry) => entry.id === id);
  if (!sale || !salesRef || !window.confirm(`注文 #${sale.orderNumber} を取り消しますか？`)) return;
  salesRef.doc(id).update({ voidedAt: new Date().toISOString() }).catch(() => showToast("取消の同期に失敗しました"));
  showToast(navigator.onLine ? `注文 #${sale.orderNumber} を取り消しました` : "取消を端末に保存しました");
}

function csvCell(value) {
  return `"${String(value ?? "").replaceAll('"', '""')}"`;
}

function exportCsv() {
  const daySales = currentDaySales();
  if (!daySales.length) {
    showToast("保存する会計履歴がありません");
    return;
  }
  const rows = [["注文番号", "営業日", "日時", "端末", "状態", "支払方法", "商品名", "単価", "数量", "小計", "会計合計"]];
  daySales.slice().reverse().forEach((sale) => {
    sale.items.forEach((item) => rows.push([
      sale.orderNumber,
      sale.businessDate,
      new Date(sale.createdAt).toLocaleString("ja-JP"),
      sale.deviceCode || "",
      sale.voidedAt ? "取消" : "有効",
      sale.payment,
      item.name,
      item.price,
      item.quantity,
      item.price * item.quantity,
      sale.total
    ]));
  });
  const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `matsuri-pos-${todayKey()}.csv`;
  link.click();
  URL.revokeObjectURL(url);
  showToast("本日分のCSVを保存しました");
}

async function resetData() {
  const targets = activeSales();
  if (!targets.length) return showToast("取消するデータがありません");
  if (!navigator.onLine) return showToast("一括取消はオンライン時に行ってください");
  if (!window.confirm("本日の有効な会計をすべて取り消します。よろしいですか？")) return;
  if (!window.confirm("最終確認：全端末の本日売上が0円になります。続けますか？")) return;

  try {
    for (let i = 0; i < targets.length; i += 400) {
      const batch = firebase.firestore().batch();
      targets.slice(i, i + 400).forEach((sale) => batch.update(salesRef.doc(sale.id), { voidedAt: new Date().toISOString() }));
      await batch.commit();
    }
    showToast("本日の会計をすべて取り消しました");
  } catch (error) {
    showToast("一括取消を完了できませんでした");
  }
}

function switchTab(name) {
  document.querySelectorAll(".tab").forEach((tab) => {
    const active = tab.dataset.tab === name;
    tab.classList.toggle("active", active);
    tab.setAttribute("aria-selected", String(active));
  });
  document.querySelectorAll(".view").forEach((view) => view.classList.remove("active"));
  el(`${name}View`).classList.add("active");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function updateConnection() {
  const status = el("connectionStatus");
  status.className = "status-pill";
  if (!navigator.onLine) {
    status.textContent = "オフライン保存";
    status.classList.add("offline");
  } else if (syncState === "synced") {
    status.textContent = "同期済み";
    status.classList.add("synced");
  } else {
    status.textContent = "同期中";
    status.classList.add("syncing");
  }
}

function renderAll() {
  renderRegister();
  renderProgress();
  renderHistory();
}

async function connectFirebase() {
  firebase.initializeApp(FIREBASE_CONFIG);
  const db = firebase.firestore();
  try {
    await db.enablePersistence({ synchronizeTabs: true });
  } catch (error) {
    // 複数タブ競合などで永続化できない場合も、オンライン同期は継続する。
  }

  firebase.auth().onAuthStateChanged(async (user) => {
    if (!user) {
      try {
        await firebase.auth().signInAnonymously();
      } catch (error) {
        syncState = "error";
        updateConnection();
        showToast("端末認証に失敗しました");
      }
      return;
    }

    salesRef = db.collection("events").doc(EVENT_ID).collection("sales");
    renderRegister();
    salesRef.orderBy("createdAt", "desc").onSnapshot({ includeMetadataChanges: true }, (snapshot) => {
      sales = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
      syncState = snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites ? "syncing" : "synced";
      updateConnection();
      renderAll();
    }, () => {
      syncState = "error";
      updateConnection();
      showToast("売上データを同期できません");
    });
  });
}

document.addEventListener("click", (event) => {
  const productButton = event.target.closest("[data-product]");
  if (productButton && productButton.classList.contains("product-button")) updateCart(productButton.dataset.product, 1);
  const quantityButton = event.target.closest("[data-quantity]");
  if (quantityButton) updateCart(quantityButton.dataset.product, Number(quantityButton.dataset.quantity));
  const tab = event.target.closest(".tab");
  if (tab) switchTab(tab.dataset.tab);
  const payment = event.target.closest("[data-payment]");
  if (payment) setPayment(payment.dataset.payment);
  const cash = event.target.closest("[data-cash]");
  if (cash) {
    el("receivedAmount").value = cash.dataset.cash === "exact" ? String(cartTotal()) : cash.dataset.cash;
    updateChange();
  }
  const voidButton = event.target.closest("[data-void]");
  if (voidButton) voidSale(voidButton.dataset.void);
});

el("clearCart").addEventListener("click", () => {
  if (!cartQuantity() || window.confirm("入力中の注文をクリアしますか？")) {
    cart = {};
    renderRegister();
  }
});
el("openCheckout").addEventListener("click", openCheckout);
el("receivedAmount").addEventListener("input", updateChange);
el("completeSale").addEventListener("click", completeSale);
el("exportCsv").addEventListener("click", exportCsv);
el("resetData").addEventListener("click", resetData);
window.addEventListener("online", updateConnection);
window.addEventListener("offline", updateConnection);

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./service-worker.js").catch(() => {}));
}

updateConnection();
renderAll();

if (window.firebase) connectFirebase();
else {
  syncState = "error";
  updateConnection();
  showToast("同期機能を読み込めませんでした");
}
