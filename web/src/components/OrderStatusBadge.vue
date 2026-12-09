<script setup lang="ts">
import { BookmarkCheck, CircleCheck, CircleX, FileText, PackageCheck, Truck } from "@lucide/vue";
import { Badge } from "@/components/ui/badge";
import { statusLabel, type OrderStatus } from "@/api";

defineProps<{ status: OrderStatus }>();

const icons = {
  NEW: FileText,
  RESERVED: BookmarkCheck,
  PICKED: PackageCheck,
  SHIPPED: Truck,
  DELIVERED: CircleCheck,
  CANCELLED: CircleX,
};
</script>

<template>
  <Badge variant="outline" :data-status="status" class="h-6 gap-1.5 rounded-md bg-card px-2 font-medium">
    <component :is="icons[status]" class="size-3.5 text-muted-foreground" aria-hidden="true" />
    {{ statusLabel[status] }}
  </Badge>
</template>
