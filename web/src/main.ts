import { createApp } from "vue";
import { createRouter, createWebHistory } from "vue-router";
import App from "./App.vue";
import StockView from "./StockView.vue";
import OrdersView from "./OrdersView.vue";
import DeliveryView from "./DeliveryView.vue";
import "./style.css";

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: "/", redirect: "/stock" },
    { path: "/stock", component: StockView },
    { path: "/orders", component: OrdersView },
    { path: "/delivery", component: DeliveryView },
  ],
});

createApp(App).use(router).mount("#app");
