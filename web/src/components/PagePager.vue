<script setup lang="ts">
import { ChevronLeft, ChevronRight } from "@lucide/vue";
import { Pagination, PaginationContent, PaginationItem, PaginationNext, PaginationPrevious } from "@/components/ui/pagination";

const props = defineProps<{ offset: number; count: number; busy: boolean }>();
const emit = defineEmits<{ page: [offset: number] }>();
const PAGE_SIZE = 25;

function changePage(page: number) {
  const offset = (page - 1) * PAGE_SIZE;
  if (!props.busy && offset !== props.offset) emit("page", offset);
}
</script>

<template>
  <Pagination
    v-if="offset || count === PAGE_SIZE"
    v-slot="{ page }"
    :page="offset / PAGE_SIZE + 1"
    :items-per-page="PAGE_SIZE"
    :total="offset + Math.max(1, count) + Number(count === PAGE_SIZE)"
    aria-label="Страницы списка"
    class="justify-end border-t px-4 py-2"
    @update:page="changePage"
  >
    <PaginationContent>
      <PaginationPrevious :disabled="busy || !offset" size="sm" aria-label="Предыдущая страница">
        <ChevronLeft aria-hidden="true" /> Назад
      </PaginationPrevious>
      <PaginationItem :value="page" :is-active="true" :aria-label="`Страница ${page}`" size="icon-sm">{{ page }}</PaginationItem>
      <PaginationNext :disabled="busy || count < PAGE_SIZE" size="sm" aria-label="Следующая страница">
        Далее <ChevronRight aria-hidden="true" />
      </PaginationNext>
    </PaginationContent>
  </Pagination>
</template>
