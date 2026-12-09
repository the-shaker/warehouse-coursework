<script setup lang="ts">
import type { Component } from "vue";
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Spinner } from "@/components/ui/spinner";
import { TableEmpty } from "@/components/ui/table";

defineProps<{ columns: number; title: string; icon: Component; loading?: boolean }>();
</script>

<template>
  <TableEmpty :colspan="columns">
    <Empty class="gap-2 border-0 p-0 md:p-0">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Spinner v-if="loading" />
          <component :is="icon" v-else aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle class="text-sm font-medium text-muted-foreground">{{ loading ? "Загрузка…" : title }}</EmptyTitle>
      </EmptyHeader>
    </Empty>
  </TableEmpty>
</template>
