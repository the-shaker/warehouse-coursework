<script setup lang="ts">
import { onMounted, ref } from "vue";
import { AlertCircle, Check, Truck } from "@lucide/vue";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import OrderStatusBadge from "@/components/OrderStatusBadge.vue";
import PageHeading from "@/components/PageHeading.vue";
import PagePager from "@/components/PagePager.vue";
import TablePlaceholder from "@/components/TablePlaceholder.vue";
import { api, errorText, time, type Order } from "./api";

const rows = ref<Order[]>([]);
const busy = ref(false);
const error = ref("");
const offset = ref(0);

async function refresh(page = offset.value, complete?: string) {
  busy.value = true;
  error.value = "";
  try {
    if (complete) await api.act(complete, "DELIVER");
    rows.value = await api.orders(["SHIPPED", "DELIVERED"], page);
    offset.value = page;
  } catch (cause) {
    error.value = errorText(cause);
  } finally {
    busy.value = false;
  }
}
onMounted(() => refresh());
</script>

<template>
  <PageHeading title="Доставка" />
  <Alert v-if="error" variant="destructive" role="alert" class="mb-4">
    <AlertCircle aria-hidden="true" />
    <AlertDescription>{{ error }}</AlertDescription>
  </Alert>
  <Card class="gap-0 overflow-hidden py-0 shadow-xs">
    <CardHeader class="border-b px-5 py-5">
      <CardTitle class="flex items-center gap-2.5 text-lg">
        <Truck class="size-[1.125rem] text-primary" aria-hidden="true" /> Отправления
      </CardTitle>
    </CardHeader>
    <Table>
      <TableHeader class="bg-muted/70">
        <TableRow>
          <TableHead class="pl-5">Заказ</TableHead><TableHead>Трек-номер</TableHead><TableHead>Перевозчик</TableHead>
          <TableHead>Передан в доставку</TableHead><TableHead>Статус</TableHead><TableHead class="pr-5 text-right">Вручение</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow v-for="order in rows" :key="order.id">
          <TableCell class="pl-5 font-mono">{{ order.externalNumber }}</TableCell>
          <TableCell class="max-w-56 font-mono text-xs break-all whitespace-normal">{{ order.shipment?.trackingNumber }}</TableCell>
          <TableCell>{{ order.shipment?.carrier }}</TableCell>
          <TableCell class="text-muted-foreground">{{ order.shipment ? time(order.shipment.dispatchedAt) : "—" }}</TableCell>
          <TableCell><OrderStatusBadge :status="order.status" /></TableCell>
          <TableCell class="pr-5 text-right">
            <Button v-if="order.status === 'SHIPPED'" size="sm" :disabled="busy" @click="refresh(offset, order.id)">
              <Check aria-hidden="true" /> Отметить вручение
            </Button>
            <span v-else-if="order.shipment?.deliveredAt" class="text-muted-foreground">{{ time(order.shipment.deliveredAt) }}</span>
          </TableCell>
        </TableRow>
        <TablePlaceholder v-if="!rows.length" :columns="6" title="Отправлений пока нет" :icon="Truck" :loading="busy" />
      </TableBody>
    </Table>
    <PagePager :offset="offset" :count="rows.length" :busy="busy" @page="refresh" />
  </Card>
</template>
