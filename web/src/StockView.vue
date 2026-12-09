<script setup lang="ts">
import { onMounted, ref } from "vue";
import { AlertCircle, ArrowDownToLine, Boxes, History, PackagePlus, Search } from "@lucide/vue";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import PageHeading from "@/components/PageHeading.vue";
import PagePager from "@/components/PagePager.vue";
import TablePlaceholder from "@/components/TablePlaceholder.vue";
import { api, errorText, time, type Item, type Movement } from "./api";

const items = ref<Item[]>([]);
const movements = ref<Movement[]>([]);
const selected = ref("");
const search = ref("");
const offset = ref(0);
const sku = ref("");
const name = ref("");
const receiptSku = ref("");
const quantity = ref(1);
const busy = ref(false);
const error = ref("");
const showProduct = ref(false);
const showReceipt = ref(false);
let receipt: { key: string; id: string } | undefined;
const movementLabel: Record<string, string> = {
  RECEIVE: "Приход", RESERVE: "Резерв", RELEASE: "Освобождение", CONSUME: "Списание",
};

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

const load = async () => { items.value = await api.stock(search.value, offset.value); };
const changePage = (page: number) => run(async () => { offset.value = page; await load(); });
const product = () => run(async () => {
  await api.addProduct(sku.value, name.value);
  receiptSku.value = sku.value.trim().toUpperCase();
  sku.value = "";
  name.value = "";
  showProduct.value = false;
  await load();
});
const receive = () => run(async () => {
  const key = `${receiptSku.value.trim().toUpperCase()}:${quantity.value}`;
  if (receipt?.key !== key) receipt = { key, id: crypto.randomUUID() };
  await api.receive(receipt.id, receiptSku.value, quantity.value);
  receipt = undefined;
  showReceipt.value = false;
  await load();
  if (selected.value) movements.value = await api.movements(selected.value);
});
const showMovements = (sku: string) => run(async () => {
  movements.value = await api.movements(sku);
  selected.value = sku;
  receiptSku.value = sku;
});
onMounted(() => run(load));
</script>

<template>
  <PageHeading title="Склад">
    <template #actions>
      <Dialog v-model:open="showProduct" @update:open="error = ''">
        <DialogTrigger as-child>
          <Button variant="outline"><PackagePlus aria-hidden="true" /> Новый товар</Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Новый товар</DialogTitle>
            <DialogDescription>Укажите уникальный SKU и наименование товара.</DialogDescription>
          </DialogHeader>
          <form class="grid gap-4" @submit.prevent="product">
            <FieldGroup class="gap-4">
                <Alert v-if="error" variant="destructive" role="alert">
                  <AlertCircle aria-hidden="true" />
                  <AlertDescription>{{ error }}</AlertDescription>
                </Alert>
                <Field>
                  <FieldLabel for="new-sku">SKU</FieldLabel>
                  <Input id="new-sku" v-model="sku" required maxlength="32" />
                </Field>
                <Field>
                  <FieldLabel for="new-name">Наименование</FieldLabel>
                  <Input id="new-name" v-model="name" required maxlength="100" />
                </Field>
            </FieldGroup>
            <DialogFooter>
              <DialogClose as-child><Button type="button" variant="outline">Закрыть</Button></DialogClose>
              <Button :disabled="busy"><PackagePlus aria-hidden="true" /> Добавить товар</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog v-model:open="showReceipt" @update:open="error = ''">
        <DialogTrigger as-child>
          <Button><ArrowDownToLine aria-hidden="true" /> Приёмка</Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Приёмка товара</DialogTitle>
            <DialogDescription>Укажите SKU существующего товара и количество в приходе.</DialogDescription>
          </DialogHeader>
          <form class="grid gap-4" @submit.prevent="receive">
            <FieldGroup class="gap-4">
                <Alert v-if="error" variant="destructive" role="alert">
                  <AlertCircle aria-hidden="true" />
                  <AlertDescription>{{ error }}</AlertDescription>
                </Alert>
                <Field>
                  <FieldLabel for="receipt-sku">SKU</FieldLabel>
                  <Input id="receipt-sku" v-model="receiptSku" required maxlength="32" />
                </Field>
                <Field>
                  <FieldLabel for="receipt-quantity">Количество</FieldLabel>
                  <Input id="receipt-quantity" v-model.number="quantity" type="number" min="1" max="1000000" required />
                </Field>
            </FieldGroup>
            <DialogFooter>
              <DialogClose as-child><Button type="button" variant="outline">Закрыть</Button></DialogClose>
              <Button :disabled="busy"><ArrowDownToLine aria-hidden="true" /> Принять товар</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </template>
  </PageHeading>

  <Alert v-if="error && !showProduct && !showReceipt" variant="destructive" role="alert" class="mb-4">
    <AlertCircle aria-hidden="true" />
    <AlertDescription>{{ error }}</AlertDescription>
  </Alert>

  <div class="grid items-start gap-5" :class="selected && '2xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]'">
    <Card class="min-w-0 gap-0 overflow-hidden py-0 shadow-xs">
      <CardHeader class="flex flex-wrap items-center justify-between gap-4 border-b px-5 py-5">
        <CardTitle class="flex items-center gap-2.5 text-lg">
          <Boxes class="size-[1.125rem] text-primary" aria-hidden="true" /> Остатки
        </CardTitle>
        <form class="w-full sm:w-64" @submit.prevent="changePage(0)">
          <InputGroup class="bg-card">
            <InputGroupAddon><Search aria-hidden="true" /></InputGroupAddon>
            <InputGroupInput v-model="search" aria-label="Поиск по SKU или названию" placeholder="SKU или название" maxlength="100" />
            <InputGroupAddon align="inline-end">
              <InputGroupButton type="submit" :disabled="busy">Найти</InputGroupButton>
            </InputGroupAddon>
          </InputGroup>
        </form>
      </CardHeader>
      <Table>
        <TableHeader class="bg-muted/70">
          <TableRow>
            <TableHead class="pl-5">SKU</TableHead>
            <TableHead>Товар</TableHead>
            <TableHead class="text-right">На складе</TableHead>
            <TableHead class="text-right">В резерве</TableHead>
            <TableHead class="pr-5 text-right">Доступно</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow v-for="item in items" :key="item.sku" :data-state="item.sku === selected ? 'selected' : undefined">
            <TableCell class="pl-5">
              <Button variant="link" class="h-auto p-0 text-left font-mono" :disabled="busy" @click="showMovements(item.sku)">
                {{ item.sku }}
              </Button>
            </TableCell>
            <TableCell class="whitespace-normal">{{ item.name }}</TableCell>
            <TableCell class="text-right tabular-nums">{{ item.onHand }}</TableCell>
            <TableCell class="text-right tabular-nums">{{ item.reserved }}</TableCell>
            <TableCell class="pr-5 text-right font-medium tabular-nums" :class="!item.available && 'text-muted-foreground'">
              {{ item.available }}
            </TableCell>
          </TableRow>
          <TablePlaceholder v-if="!items.length" :columns="5" title="Товары не найдены" :icon="Boxes" :loading="busy" />
        </TableBody>
      </Table>
      <PagePager :offset="offset" :count="items.length" :busy="busy" @page="changePage" />
    </Card>

    <Card v-if="selected" class="min-w-0 gap-0 overflow-hidden py-0 shadow-xs">
      <CardHeader class="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-5">
        <CardTitle class="flex items-center gap-2.5 text-lg">
          <History class="size-[1.125rem] text-primary" aria-hidden="true" /> Движения
        </CardTitle>
        <Badge variant="outline" class="rounded-md font-mono">{{ selected }}</Badge>
      </CardHeader>
      <Table>
        <TableHeader class="bg-muted/70">
          <TableRow><TableHead class="pl-5">Операция</TableHead><TableHead>Количество</TableHead><TableHead class="pr-5">Время</TableHead></TableRow>
        </TableHeader>
        <TableBody>
          <TableRow v-for="movement in movements" :key="movement.operationId">
            <TableCell class="pl-5">{{ movementLabel[movement.type] }}</TableCell>
            <TableCell class="tabular-nums">{{ movement.lines.find((line) => line.sku === selected)?.quantity }}</TableCell>
            <TableCell class="pr-5 text-muted-foreground">{{ time(movement.at) }}</TableCell>
          </TableRow>
          <TablePlaceholder v-if="!movements.length" :columns="3" title="Движений пока нет" :icon="History" />
        </TableBody>
      </Table>
    </Card>
  </div>
</template>
