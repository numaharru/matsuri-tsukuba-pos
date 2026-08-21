"use strict";

const PRODUCTS = [
  { id: "yakitori", name: "焼き鳥4本セット", price: 1000, target: 250, icon: "🍗", tone: "red" },
  { id: "karaage", name: "からあげ", price: 500, target: 175, icon: "🥡", tone: "orange" },
  { id: "potato", name: "フライドポテト", price: 400, target: 175, icon: "🍟", tone: "yellow" },
  { id: "kakigori", name: "かき氷", price: 300, target: 300, icon: "🍧" },
  { id: "softdrink", name: "ソフトドリンク", price: 300, target: 50, icon: "🥤", tone: "blue" },
  { id: "beer", name: "ビール", price: 500, target: 250, icon: "🍺", tone: "yellow" },
  { id: "highball", name: "ハイボール", price: 400, target: 112, icon: "🥃" },
  { id: "sour", name: "サワー・カクテル", price: 400, target: 113, icon: "🍹", tone: "pink" },
  { id: "tequila", name: "テキーラ", price: 500, target: 50, icon: "🍋", tone: "green" }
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
let cartUnitPrices = {};
let sales = [];
let toastTimer;
let completionTimer;
let syncCompleteTimer;
let salesRef = null;
let syncState = "starting";
let pendingCount = 0;
let lastCompletedSale = null;
let discountProductId = null;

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
  return PRODUCTS.reduce((sum, product) => sum + unitPriceFor(product) * (cart[product.id] || 0), 0);
}

function unitPriceFor(product) {
  return cartUnitPrices[product.id] ?? product.price;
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
      <button class="product-button ${product.tone ? `tone-${product.tone}` : ""}" type="button" data-product="${product.id}" aria-label="${product.name}を追加 ${yen(product.price)}">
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
  if (next === 0) {
    delete cart[productId];
    delete cartUnitPrices[productId];
  }
  else cart[productId] = next;
  renderRegister();
}

function renderRegister() {
  renderProducts();
  const items = PRODUCTS.filter((product) => cart[product.id]);
  el("cartEmpty").hidden = items.length > 0;
  el("cartItems").innerHTML = items.map((product) => {
    const unitPrice = unitPriceFor(product);
    const discount = product.price - unitPrice;
    return `
    <div class="cart-row">
      <div class="cart-row-main">
        <div class="cart-row-name">${product.name}</div>
        <div class="cart-row-price">
          ${discount ? `<s>${yen(product.price)}</s> <strong>${yen(unitPrice)}</strong>／個` : `${yen(unitPrice * cart[product.id])}`}
        </div>
        <button class="line-discount-button ${discount ? "active" : ""}" type="button" data-discount-product="${product.id}">
          ${discount ? `${yen(discount)}引き` : "値引き"}
        </button>
      </div>
      <div class="quantity-control" aria-label="${product.name}の数量">
        <button type="button" data-quantity="-1" data-product="${product.id}" aria-label="1つ減らす">−</button>
        <span>${cart[product.id]}</span>
        <button type="button" data-quantity="1" data-product="${product.id}" aria-label="1つ増やす">＋</button>
      </div>
    </div>`;
  }).join("");
  el("cartCount").textContent = `${cartQuantity()}点`;
  el("cartTotal").textContent = yen(cartTotal());
  document.querySelectorAll("[data-checkout]").forEach((button) => {
    button.disabled = items.length === 0 || !salesRef;
  });
}

function openDiscount(productId) {
  const product = PRODUCTS.find((entry) => entry.id === productId);
  if (!product || !cart[productId]) return;
  discountProductId = productId;
  el("discountProductName").textContent = product.name;
  el("discountListPrice").textContent = yen(product.price);
  el("discountPrice").value = String(unitPriceFor(product));
  el("discountError").textContent = "";
  el("discountDialog").showModal();
}

function setDiscountPreset(type) {
  const product = PRODUCTS.find((entry) => entry.id === discountProductId);
  if (!product) return;
  const prices = {
    minus100: Math.max(1, product.price - 100),
    minus200: Math.max(1, product.price - 200),
    half: Math.max(1, Math.floor(product.price / 2)),
    regular: product.price
  };
  el("discountPrice").value = String(prices[type]);
  el("discountError").textContent = "";
}

function applyDiscount() {
  const product = PRODUCTS.find((entry) => entry.id === discountProductId);
  if (!product) return;
  const price = Number(el("discountPrice").value);
  if (!Number.isFinite(price) || price < 1 || price > product.price) {
    el("discountError").textContent = `1円から${yen(product.price)}の範囲で入力してください`;
    return;
  }
  if (price === product.price) delete cartUnitPrices[product.id];
  else cartUnitPrices[product.id] = Math.floor(price);
  el("discountDialog").close();
  discountProductId = null;
  renderRegister();
}

function updateChange() {
  const total = cartTotal();
  const received = receivedAmountValue();
  const change = received - total;
  const display = el("changeDisplay");
  display.className = "change-display";
  if (!el("receivedAmount").value) display.classList.add("neutral");
  else if (change < 0) display.classList.add("short");
  display.querySelector("span").textContent = change < 0 ? "不足" : "お釣り";
  display.querySelector("strong").textContent = yen(Math.abs(change));
}

function receivedAmountValue() {
  return Number(el("receivedAmount").value.replace(/\D/g, "") || 0);
}

function setReceivedAmount(value) {
  const received = Math.max(0, Math.min(999999, Math.floor(Number(value) || 0)));
  el("receivedAmount").value = received ? received.toLocaleString("ja-JP") : "";
  el("checkoutError").textContent = "";
  updateChange();
}

function inputCashKey(key) {
  let digits = el("receivedAmount").value.replace(/\D/g, "");
  if (key === "clear") digits = "";
  else if (key === "backspace") digits = digits.slice(0, -1);
  else if (/^\d{1,2}$/.test(key)) digits = `${digits}${key}`.replace(/^0+/, "").slice(0, 6);
  setReceivedAmount(digits ? Number(digits) : 0);
}

function renderCashShortcuts(total) {
  const nextThousand = Math.ceil((total + 1) / 1000) * 1000;
  const candidates = [total, nextThousand, 2000, 5000, 10000, 20000];
  const amounts = [...new Set(candidates.filter((amount) => amount >= total))].slice(0, 4);
  el("cashShortcuts").innerHTML = amounts.map((amount) => `
    <button type="button" data-cash="${amount}"${amount === total ? ' class="cash-exact-shortcut"' : ""}>
      ${amount === total ? "<span>ぴったり</span>" : ""}<strong>${yen(amount)}</strong>
    </button>
  `).join("");
}

function openCashCheckout() {
  const total = cartTotal();
  if (!total || !salesRef) return;
  el("checkoutTotal").textContent = yen(total);
  setReceivedAmount(0);
  renderCashShortcuts(total);
  el("checkoutError").textContent = "";
  el("checkoutDialog").showModal();
}

function completeSale(method = "現金", receivedAmount = null) {
  const total = cartTotal();
  if (!total || !salesRef) return;
  const received = receivedAmount === null ? total : Number(receivedAmount || 0);
  if (method === "現金" && received < total) {
    el("checkoutError").textContent = "お預かり金額が不足しています";
    return;
  }

  const orderNumber = nextOrderNumber();
  const items = PRODUCTS.filter((product) => cart[product.id]).map((product) => {
    const price = unitPriceFor(product);
    return {
      id: product.id,
      name: product.name,
      listPrice: product.price,
      discount: product.price - price,
      price,
      quantity: cart[product.id]
    };
  });
  const id = `${getDeviceId()}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const sale = {
    orderNumber,
    businessDate: todayKey(),
    createdAt: new Date().toISOString(),
    deviceId: getDeviceId(),
    deviceCode: getDeviceCode(),
    items,
    total,
    payment: method,
    received,
    change: received - total,
    voidedAt: null
  };

  salesRef.doc(id).set(sale).catch(() => showToast("会計の同期に失敗しました。通信を確認してください"));
  cart = {};
  cartUnitPrices = {};
  if (el("checkoutDialog").open) el("checkoutDialog").close();
  renderRegister();
  showSaleComplete({ id, ...sale });
}

function showSaleComplete(sale) {
  lastCompletedSale = sale;
  el("completeTitle").textContent = `注文 #${sale.orderNumber}　会計完了`;
  el("completeSummary").textContent = `${sale.payment}・${yen(sale.total)}`;
  el("saleComplete").hidden = false;
  window.clearTimeout(completionTimer);
  completionTimer = window.setTimeout(hideSaleComplete, 6500);
}

function hideSaleComplete() {
  el("saleComplete").hidden = true;
  lastCompletedSale = null;
}

function undoLastSale() {
  if (!lastCompletedSale || !salesRef) return hideSaleComplete();
  const sale = lastCompletedSale;
  salesRef.doc(sale.id).update({ voidedAt: new Date().toISOString() })
    .catch(() => showToast("取消の同期に失敗しました"));
  hideSaleComplete();
  showToast(`注文 #${sale.orderNumber} を取り消しました`);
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
  const voidedCount = daySales.filter((sale) => sale.voidedAt).length;
  el("historyEmpty").hidden = daySales.length > 0;
  el("deleteVoided").disabled = voidedCount === 0;
  el("deleteVoided").textContent = voidedCount ? `取消済みを削除（${voidedCount}件）` : "取消済みを削除";
  el("historyList").innerHTML = daySales.map((sale) => `
    <article class="history-card" style="${sale.voidedAt ? "opacity:.48" : ""}">
      <div class="history-top">
        <span class="history-order">注文 #${sale.orderNumber}${sale.voidedAt ? "（取消済）" : ""}</span>
        <span class="history-total">${yen(sale.total)}</span>
      </div>
      <div class="history-meta">${formatDate(sale.createdAt)} ・ ${sale.payment} ・ 端末${sale.deviceCode || "---"}</div>
      <div class="history-items">${sale.items.map((item) => {
        const discount = item.discount || 0;
        return `${item.name} × ${item.quantity}${discount ? `　<span class="history-discount">${yen(discount)}引き／個</span>` : ""}`;
      }).join("<br>")}</div>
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
  const rows = [["注文番号", "営業日", "日時", "端末", "状態", "支払方法", "商品名", "通常単価", "販売単価", "値引額（1個）", "数量", "小計", "会計合計"]];
  daySales.slice().reverse().forEach((sale) => {
    sale.items.forEach((item) => rows.push([
      sale.orderNumber,
      sale.businessDate,
      new Date(sale.createdAt).toLocaleString("ja-JP"),
      sale.deviceCode || "",
      sale.voidedAt ? "取消" : "有効",
      sale.payment,
      item.name,
      item.listPrice ?? item.price,
      item.price,
      item.discount || 0,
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

async function deleteVoidedSales() {
  const targets = currentDaySales().filter((sale) => sale.voidedAt);
  if (!targets.length) return showToast("本日の取消済みデータはありません");
  if (!navigator.onLine) return showToast("削除はオンライン時に行ってください");
  if (!window.confirm(`本日の取消済み ${targets.length}件を完全に削除しますか？`)) return;
  if (!window.confirm("最終確認：削除した会計は復元できず、CSVにも残りません。削除しますか？")) return;

  try {
    for (let i = 0; i < targets.length; i += 400) {
      const batch = firebase.firestore().batch();
      targets.slice(i, i + 400).forEach((sale) => batch.delete(salesRef.doc(sale.id)));
      await batch.commit();
    }
    showToast(`取消済み ${targets.length}件を削除しました`);
  } catch (error) {
    showToast("取消済みデータを削除できませんでした");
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
  const label = el("connectionLabel");
  status.className = "status-pill";
  if (!navigator.onLine) {
    label.textContent = `オフライン・未同期 ${pendingCount}件`;
    status.classList.add("offline");
  } else if (syncState === "complete") {
    label.textContent = "同期完了";
    status.classList.add("synced");
  } else if (syncState === "synced") {
    label.textContent = "同期済み・未同期 0件";
    status.classList.add("synced");
  } else if (syncState === "error") {
    label.textContent = "同期エラー";
    status.classList.add("error");
  } else {
    label.textContent = pendingCount ? `同期中・残り ${pendingCount}件` : "同期中…";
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
      const wasSyncing = syncState === "syncing" && pendingCount > 0;
      sales = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
      pendingCount = snapshot.docs.filter((doc) => doc.metadata.hasPendingWrites).length;
      const nextState = snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites ? "syncing" : "synced";
      syncState = wasSyncing && nextState === "synced" ? "complete" : nextState;
      updateConnection();
      renderAll();
      if (syncState === "complete") {
        window.clearTimeout(syncCompleteTimer);
        syncCompleteTimer = window.setTimeout(() => {
          syncState = "synced";
          updateConnection();
        }, 2200);
      }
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
  const checkout = event.target.closest("[data-checkout]");
  if (checkout && !checkout.disabled) {
    if (checkout.dataset.checkout === "change") openCashCheckout();
    else completeSale(checkout.dataset.checkout === "paypay" ? "PayPay" : "現金");
  }
  const cash = event.target.closest("[data-cash]");
  if (cash) {
    setReceivedAmount(cash.dataset.cash);
  }
  const cashKey = event.target.closest("[data-cash-key]");
  if (cashKey) inputCashKey(cashKey.dataset.cashKey);
  const discountButton = event.target.closest("[data-discount-product]");
  if (discountButton) openDiscount(discountButton.dataset.discountProduct);
  const discountPreset = event.target.closest("[data-discount-preset]");
  if (discountPreset) setDiscountPreset(discountPreset.dataset.discountPreset);
  const voidButton = event.target.closest("[data-void]");
  if (voidButton) voidSale(voidButton.dataset.void);
});

el("clearCart").addEventListener("click", () => {
  if (!cartQuantity() || window.confirm("入力中の注文をクリアしますか？")) {
    cart = {};
    cartUnitPrices = {};
    renderRegister();
  }
});
el("completeSale").addEventListener("click", () => completeSale("現金", receivedAmountValue()));
el("applyDiscount").addEventListener("click", applyDiscount);
el("undoLastSale").addEventListener("click", undoLastSale);
el("dismissSaleComplete").addEventListener("click", hideSaleComplete);
el("exportCsv").addEventListener("click", exportCsv);
el("resetData").addEventListener("click", resetData);
el("deleteVoided").addEventListener("click", deleteVoidedSales);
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
