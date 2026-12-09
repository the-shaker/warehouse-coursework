<script setup lang="ts">
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";

defineProps<{ title: string }>();
</script>

<template>
  <div class="mb-6 flex flex-wrap items-center justify-between gap-4">
    <div class="flex items-center gap-3">
      <SidebarTrigger aria-label="Переключить боковую панель" class="-ml-1 size-8" />
      <Separator orientation="vertical" class="data-[orientation=vertical]:h-5" />
      <h1 class="text-3xl font-semibold tracking-tight">{{ title }}</h1>
    </div>
    <div v-if="$slots.actions" class="flex flex-wrap gap-2">
      <slot name="actions" />
    </div>
  </div>
</template>
