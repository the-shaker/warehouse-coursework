<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { AlertCircle, ClipboardList, Clock3, ListFilter, PackageCheck, Plus, RotateCw, Trash2, Truck, X } from "@lucide/vue";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import OrderStatusBadge from "@/components/OrderStatusBadge.vue";
import PageHeading from "@/components/PageHeading.vue";
import PagePager from "@/components/PagePager.vue";
import TablePlaceholder from "@/components/TablePlaceholder.vue";
import { actionLabel, api, errorText, statusLabel, time, type Line, type Order, type OrderAction, type OrderStatus } from "./api";

const orders = ref<Order[]>([]);
const selected = ref<Order | null>(null);
const filter = ref<OrderStatus | "">("");
const offset = ref(0);
const showCreate = ref(false);
const externalNumber = ref("");
const lines = ref<Line[]>([{ sku: "", quantity: 1 }]);
const busy = ref(false);
const error = ref("");
const selectionError = ref("");
const availableActions: Partial<Record<OrderStatus, OrderAction[]>> = {
  NEW: ["RESERVE", "CANCEL"], RESERVED: ["PICK", "CANCEL"], PICKED: ["DISPATCH", "CANCEL"],
};
const actionIcon = { RESERVE: PackageCheck, PICK: PackageCheck, CANCEL: X, DISPATCH: Truck, DELIVER: PackageCheck };
const actions = computed(() => {
  const order = selected.value;
  if (!order) return [];
  return order.pendingAction ? [order.pendingAction.action] : availableActions[order.status] ?? [];
});

async function run(action: () => Promise<void>) {
  busy.value = true;
  error.value = "";
  try {
    await action();
  } catch (cause) {
    error.value = errorText(cause);
  } finally {
    busy.value = false;
  }
}

const load = async () => {
  orders.value = await api.orders(filter.value ? [filter.value] : undefined, offset.value);
};
const changePage = (page: number) => run(async () => { offset.value = page; await load(); });
function filterChanged(value: unknown) {
  if (typeof value !== "string") return;
  filter.value = value === "all" ? "" : value as OrderStatus;
  void changePage(0);
}
const open = (id: string) => run(async () => { selectionError.value = ""; selected.value = await api.order(id); });
const create = () => run(async () => {
  selected.value = await api.addOrder(externalNumber.value, lines.value);
  showCreate.value = false;
  selectionError.value = "";
  externalNumber.value = "";
  lines.value = [{ sku: "", quantity: 1 }];
  filter.value = "";
  offset.value = 0;
  await load();
});
const act = (action: OrderAction) => run(async () => {
  const order = selected.value;
  if (!order) return;
  selectionError.value = "";
  try {
    selected.value = await api.act(order.id, action);
  } catch (cause) {
    selectionError.value = errorText(cause);
    selected.value = await api.order(order.id);
  }
  await load();
});
onMounted(() => run(load));
</script>

<template>
  <PageHeading title="Заказы">
    <template #actions>
      <Dialog v-model:open="showCreate" @update:open="error = ''">
        <DialogTrigger as-child>
          <Button><Plus aria-hidden="true" /> Новый заказ</Button>
        </DialogTrigger>
        <DialogContent class="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Новый заказ</DialogTitle>
            <DialogDescription>Укажите внешний номер заказа и от одной до десяти товарных позиций.</DialogDescription>
          </DialogHeader>
          <form class="grid gap-4" @submit.prevent="create">
            <FieldGroup class="gap-4">
              <Alert v-if="error" variant="destructive" role="alert">
                <AlertCircle aria-hidden="true" />
                <AlertDescription>{{ error }}</AlertDescription>
              </Alert>
              <Field>
                <FieldLabel for="order-number">Номер заказа</FieldLabel>
                <Input id="order-number" v-model="externalNumber" required maxlength="64" />
              </Field>
              <div
                v-for="(line, index) in lines"
                :key="index"
                class="grid grid-cols-[minmax(0,1fr)_6.5rem_auto] items-end gap-3"
              >
                <Field>
                  <FieldLabel :for="`line-sku-${index}`">SKU</FieldLabel>
                  <Input :id="`line-sku-${index}`" v-model="line.sku" required maxlength="32" />
                </Field>
                <Field>
                  <FieldLabel :for="`line-quantity-${index}`">Количество</FieldLabel>
                  <Input :id="`line-quantity-${index}`" v-model.number="line.quantity" type="number" min="1" max="1000000" required />
                </Field>
                <Button
                  type="button" size="icon" variant="outline" :disabled="lines.length === 1"
                  :aria-label="`Удалить строку ${index + 1}`" @click="lines.splice(index, 1)"
                >
                  <Trash2 aria-hidden="true" />
                </Button>
              </div>
              <Button
                type="button" variant="outline" class="justify-self-start" :disabled="lines.length === 10"
                @click="lines.push({ sku: '', quantity: 1 })"
              >
                <Plus aria-hidden="true" /> Добавить строку
              </Button>
            </FieldGroup>
            <DialogFooter>
              <DialogClose as-child><Button type="button" variant="outline">Закрыть</Button></DialogClose>
              <Button :disabled="busy"><Plus aria-hidden="true" /> Создать заказ</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </template>
  </PageHeading>

  <Alert v-if="error && !showCreate" variant="destructive" role="alert" class="mb-4">
    <AlertCircle aria-hidden="true" />
    <AlertDescription>{{ error }}</AlertDescription>
  </Alert>

  <div class="grid items-start gap-5" :class="selected && 'xl:grid-cols-[minmax(0,1.3fr)_minmax(22rem,1fr)]'">
    <Card class="min-w-0 gap-0 overflow-hidden py-0 shadow-xs">
      <CardHeader class="flex flex-wrap items-center justify-between gap-4 border-b px-5 py-5">
        <CardTitle class="flex items-center gap-2.5 text-lg">
          <ClipboardList class="size-[1.125rem] text-primary" aria-hidden="true" /> Список заказов
        </CardTitle>
        <Select :model-value="filter || 'all'" :disabled="busy" @update:model-value="filterChanged">
          <SelectTrigger aria-label="Статус заказа" class="bg-card">
            <ListFilter aria-hidden="true" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="end">
            <SelectItem value="all">Все статусы</SelectItem>
            <SelectItem v-for="(label, status) in statusLabel" :key="status" :value="status">{{ label }}</SelectItem>
          </SelectContent>
        </Select>
      </CardHeader>
      <Table>
        <TableHeader class="bg-muted/70">
          <TableRow>
            <TableHead class="pl-5">Номер</TableHead><TableHead>Статус</TableHead>
            <TableHead class="text-right">Позиций</TableHead><TableHead class="pr-5">Обновлён</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow v-for="order in orders" :key="order.id" :data-state="order.id === selected?.id ? 'selected' : undefined">
            <TableCell class="pl-5">
              <Button variant="link" class="h-auto p-0 text-left font-mono" :disabled="busy" @click="open(order.id)">
                {{ order.externalNumber }}
              </Button>
            </TableCell>
            <TableCell><OrderStatusBadge :status="order.status" /></TableCell>
            <TableCell class="text-right tabular-nums">{{ order.lines.length }}</TableCell>
            <TableCell class="pr-5 text-muted-foreground">{{ time(order.updatedAt) }}</TableCell>
          </TableRow>
          <TablePlaceholder v-if="!orders.length" :columns="4" title="Заказы не найдены" :icon="ClipboardList" :loading="busy" />
        </TableBody>
      </Table>
      <PagePager :offset="offset" :count="orders.length" :busy="busy" @page="changePage" />
    </Card>

    <Card v-if="selected" class="order-card min-w-0 gap-0 overflow-hidden py-0 shadow-xs xl:sticky xl:top-6">
      <CardHeader class="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-5">
        <CardTitle>
          <h2 class="text-lg font-semibold">Заказ {{ selected.externalNumber }}</h2>
        </CardTitle>
        <OrderStatusBadge :status="selected.status" />
      </CardHeader>
      <CardContent v-if="selectionError || selected.pendingAction" class="grid gap-3 px-5 pt-4 pb-0">
        <Alert v-if="selectionError" variant="destructive" role="alert" class="border-destructive/20 bg-red-50">
          <AlertCircle aria-hidden="true" />
          <AlertDescription>{{ selectionError }}</AlertDescription>
        </Alert>
        <Alert v-if="selected.pendingAction" class="bg-accent">
          <Clock3 aria-hidden="true" />
          <AlertDescription>Ожидается подтверждение склада. Можно повторить текущее действие.</AlertDescription>
        </Alert>
      </CardContent>
      <Table class="mt-4">
        <TableHeader class="bg-muted/70">
          <TableRow><TableHead class="pl-5">SKU</TableHead><TableHead class="pr-5 text-right">Количество</TableHead></TableRow>
        </TableHeader>
        <TableBody>
          <TableRow v-for="line in selected.lines" :key="line.sku">
            <TableCell class="pl-5 font-mono">{{ line.sku }}</TableCell>
            <TableCell class="pr-5 text-right tabular-nums">{{ line.quantity }}</TableCell>
          </TableRow>
        </TableBody>
      </Table>
      <CardContent v-if="selected.shipment" class="border-t px-5 py-4">
        <p class="text-sm text-muted-foreground">Трек-номер</p>
        <p class="mt-1 font-mono text-sm break-all">{{ selected.shipment.trackingNumber }}</p>
      </CardContent>
      <CardFooter v-if="actions.length" class="flex flex-wrap gap-2 border-t px-5 py-4">
        <Button
          v-for="action in actions" :key="action" :variant="action === 'CANCEL' ? 'outline' : 'default'"
          size="sm" :disabled="busy" @click="act(action)"
        >
          <component :is="selected.pendingAction ? RotateCw : actionIcon[action]" aria-hidden="true" />
          {{ selected.pendingAction ? `Повторить · ${actionLabel[action]}` : actionLabel[action] }}
        </Button>
      </CardFooter>
    </Card>
  </div>
</template>
