
const APP_VERSION = "3.0.0";
const STORAGE_KEY = "matsuri_pos_v3_sales";

const PRODUCTS = [
  {id:"yakitori", name:"焼き鳥セット", price:1000, goal:250},
  {id:"karaage", name:"唐揚げ", price:500, goal:175},
  {id:"potato", name:"ポテト", price:400, goal:175},
  {id:"kakigori", name:"かき氷", price:300, goal:300},
  {id:"beer", name:"ビール", price:500, goal:250},
  {id:"highball", name:"ハイボール・酎ハイ", price:400, goal:225},
  {id:"tequila", name:"テキーラ", price:500, goal:50},
  {id:"softdrink", name:"ソフトドリンク", price:300, goal:50}
];

const DAILY_GOAL = 752500;

const state = {
  cart: [],
  sales: loadSales(),
  payment: "現金"
};

function loadSales(){
  try{
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
  }catch{
    return [];
  }
}
function saveSales(){
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.sales));
}
function yen(n){
  return `¥${Number(n||0).toLocaleString("ja-JP")}`;
}
function toast(msg){
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.add("show");
  setTimeout(()=>el.classList.remove("show"),1600);
}
function totals(){
  const totalSales = state.sales.reduce((s,x)=>s+x.total,0);
  const totalItems = state.sales.reduce((s,x)=>s+x.items.reduce((a,b)=>a+b.qty,0),0);
  return {totalSales,totalItems};
}

function renderProducts(){
  const grid = document.getElementById("productGrid");
  grid.innerHTML = PRODUCTS.map(p=>`
    <button class="product-btn" data-id="${p.id}">
      <strong>${p.name}</strong>
      <span>${yen(p.price)}</span>
    </button>
  `).join("");
  grid.querySelectorAll(".product-btn").forEach(btn=>{
    btn.addEventListener("click",()=>addToCart(btn.dataset.id));
  });
}

function addToCart(id){
  const p = PRODUCTS.find(x=>x.id===id);
  const found = state.cart.find(x=>x.id===id);
  if(found) found.qty += 1;
  else state.cart.push({...p,qty:1});
  renderCart();
}

function changeQty(id,delta){
  const item = state.cart.find(x=>x.id===id);
  if(!item) return;
  item.qty += delta;
  if(item.qty<=0) state.cart = state.cart.filter(x=>x.id!==id);
  renderCart();
}

function renderCart(){
  const list = document.getElementById("cartList");
  if(!state.cart.length){
    list.innerHTML = '<p class="empty">商品をタップしてください</p>';
  }else{
    list.innerHTML = state.cart.map(i=>`
      <div class="cart-row">
        <div>
          <strong>${i.name}</strong>
          <div class="cart-sub">${yen(i.price)} × ${i.qty}</div>
        </div>
        <div class="qty">
          <button data-id="${i.id}" data-delta="-1">−</button>
          <strong>${i.qty}</strong>
          <button data-id="${i.id}" data-delta="1">＋</button>
        </div>
        <button class="remove-btn" data-remove="${i.id}">削除</button>
      </div>
    `).join("");
    list.querySelectorAll("[data-delta]").forEach(btn=>{
      btn.addEventListener("click",()=>changeQty(btn.dataset.id,Number(btn.dataset.delta)));
    });
    list.querySelectorAll("[data-remove]").forEach(btn=>{
      btn.addEventListener("click",()=>{
        state.cart = state.cart.filter(x=>x.id!==btn.dataset.remove);
        renderCart();
      });
    });
  }
  document.getElementById("cartTotal").textContent = yen(cartTotal());
  updateChange();
}
function cartTotal(){
  return state.cart.reduce((s,x)=>s+x.price*x.qty,0);
}
function updateChange(){
  const received = Number(document.getElementById("received").value || 0);
  const change = state.payment==="現金" ? Math.max(received-cartTotal(),0) : 0;
  document.getElementById("change").textContent = yen(change);
}

function checkout(){
  const total = cartTotal();
  if(!state.cart.length) return toast("商品を選んでください");
  if(state.payment==="現金"){
    const received = Number(document.getElementById("received").value || 0);
    if(received<total) return toast("受取金額が不足しています");
  }

  state.sales.unshift({
    id: crypto.randomUUID(),
    orderNo: nextOrderNo(),
    timestamp: new Date().toISOString(),
    payment: state.payment,
    received: Number(document.getElementById("received").value || 0),
    total,
    items: state.cart.map(x=>({id:x.id,name:x.name,price:x.price,qty:x.qty}))
  });

  saveSales();
  state.cart = [];
  document.getElementById("received").value = "";
  renderAll();
  toast("会計を記録しました");
}
function nextOrderNo(){
  const today = new Date().toISOString().slice(0,10);
  const todays = state.sales.filter(x=>x.timestamp.slice(0,10)===today);
  return todays.length+1;
}

function soldCount(id){
  return state.sales.reduce((sum,sale)=>{
    return sum + sale.items.filter(i=>i.id===id).reduce((a,b)=>a+b.qty,0);
  },0);
}

function renderSummary(){
  const {totalSales,totalItems} = totals();
  const rate = DAILY_GOAL ? Math.round(totalSales/DAILY_GOAL*100) : 0;
  document.getElementById("totalSales").textContent = yen(totalSales);
  document.getElementById("totalItems").textContent = totalItems;
  document.getElementById("goalRate").textContent = `${rate}%`;
  document.getElementById("goalBar").style.width = `${Math.min(rate,100)}%`;
  document.getElementById("remainingSales").textContent = yen(Math.max(DAILY_GOAL-totalSales,0));
}

function renderProgress(){
  const wrap = document.getElementById("progressList");
  wrap.innerHTML = PRODUCTS.map(p=>{
    const sold = soldCount(p.id);
    const rate = p.goal ? Math.round(sold/p.goal*100) : 0;
    return `
      <div class="progress-item">
        <div class="progress-head">
          <strong>${p.name}</strong>
          <span>${sold} / ${p.goal}</span>
        </div>
        <div class="bar"><div style="width:${Math.min(rate,100)}%"></div></div>
        <div class="progress-meta">達成率 ${rate}%・残り ${Math.max(p.goal-sold,0)}・売上 ${yen(sold*p.price)}</div>
      </div>
    `;
  }).join("");
}

function renderHistory(){
  const wrap = document.getElementById("historyList");
  if(!state.sales.length){
    wrap.innerHTML = '<p class="empty">まだ会計履歴がありません</p>';
    return;
  }
  wrap.innerHTML = state.sales.map(s=>{
    const dt = new Date(s.timestamp);
    return `
      <div class="history-item">
        <div class="history-head">
          <strong>#${s.orderNo} ${yen(s.total)}</strong>
          <button class="text-danger" data-cancel="${s.id}">取消</button>
        </div>
        <div>${s.items.map(i=>`${i.name}×${i.qty}`).join("、")}</div>
        <small>${dt.toLocaleString("ja-JP")}・${s.payment}</small>
      </div>
    `;
  }).join("");
  wrap.querySelectorAll("[data-cancel]").forEach(btn=>{
    btn.addEventListener("click",()=>{
      if(confirm("この会計を取り消しますか？")){
        state.sales = state.sales.filter(x=>x.id!==btn.dataset.cancel);
        saveSales();
        renderAll();
      }
    });
  });
}

function exportCsv(){
  const rows = [["注文番号","日時","支払方法","商品","数量","単価","小計"]];
  [...state.sales].reverse().forEach(s=>{
    s.items.forEach(i=>{
      rows.push([
        s.orderNo,
        new Date(s.timestamp).toLocaleString("ja-JP"),
        s.payment,
        i.name,
        i.qty,
        i.price,
        i.qty*i.price
      ]);
    });
  });
  const csv = "\uFEFF" + rows.map(r=>r.map(v=>`"${String(v).replaceAll('"','""')}"`).join(",")).join("\n");
  const blob = new Blob([csv],{type:"text/csv;charset=utf-8;"});
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `matsuri_sales_${new Date().toISOString().slice(0,10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function renderAll(){
  renderProducts();
  renderCart();
  renderSummary();
  renderProgress();
  renderHistory();
}

document.querySelectorAll(".tab").forEach(btn=>{
  btn.addEventListener("click",()=>{
    document.querySelectorAll(".tab,.panel").forEach(x=>x.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(btn.dataset.target).classList.add("active");
  });
});
document.querySelectorAll(".payment").forEach(btn=>{
  btn.addEventListener("click",()=>{
    document.querySelectorAll(".payment").forEach(x=>x.classList.remove("active"));
    btn.classList.add("active");
    state.payment = btn.dataset.payment;
    const isCash = state.payment==="現金";
    document.getElementById("receivedWrap").style.display = isCash ? "grid" : "none";
    document.getElementById("quickCash").style.display = isCash ? "grid" : "none";
    updateChange();
  });
});
document.querySelectorAll("[data-cash]").forEach(btn=>{
  btn.addEventListener("click",()=>{
    document.getElementById("received").value = btn.dataset.cash;
    updateChange();
  });
});
document.getElementById("received").addEventListener("input",updateChange);
document.getElementById("clearCart").addEventListener("click",()=>{state.cart=[];renderCart()});
document.getElementById("checkoutBtn").addEventListener("click",checkout);
document.getElementById("exportCsv").addEventListener("click",exportCsv);
document.getElementById("resetSales").addEventListener("click",()=>{
  if(confirm("売上履歴をすべて削除しますか？")){
    state.sales=[];
    saveSales();
    renderAll();
  }
});

let deferredPrompt;
window.addEventListener("beforeinstallprompt",e=>{
  e.preventDefault();
  deferredPrompt=e;
  const btn=document.getElementById("installBtn");
  btn.hidden=false;
  btn.addEventListener("click",async()=>{
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt=null;
    btn.hidden=true;
  },{once:true});
});

if("serviceWorker" in navigator){
  window.addEventListener("load",()=>navigator.serviceWorker.register("./service-worker.js"));
}

renderAll();
