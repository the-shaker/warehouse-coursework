<script setup lang="ts">
import { ClipboardList, Package, Truck, Warehouse } from "@lucide/vue";
import {
  Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarHeader, SidebarMenu,
  SidebarMenuButton, SidebarMenuItem, SidebarRail, SidebarSeparator, useSidebar,
} from "@/components/ui/sidebar";

const { setOpenMobile } = useSidebar();
const navigation = [
  { to: "/stock", label: "Склад", icon: Package },
  { to: "/orders", label: "Заказы", icon: ClipboardList },
  { to: "/delivery", label: "Доставка", icon: Truck },
];
</script>

<template>
  <Sidebar collapsible="icon" aria-label="Разделы приложения">
    <SidebarHeader class="px-3 py-3">
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton as-child size="lg" tooltip="Склад и логистика">
            <RouterLink to="/stock" @click="setOpenMobile(false)">
              <span class="grid size-8 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground">
                <Warehouse class="size-[1.125rem]" aria-hidden="true" />
              </span>
              <span class="truncate text-sm font-semibold">Склад и логистика</span>
            </RouterLink>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    </SidebarHeader>
    <SidebarSeparator class="mx-0" />
    <SidebarContent>
      <SidebarGroup class="p-3">
        <SidebarGroupContent>
          <SidebarMenu>
            <SidebarMenuItem v-for="item in navigation" :key="item.to">
              <RouterLink v-slot="{ href, navigate, isActive }" :to="item.to" custom>
                <SidebarMenuButton as-child :is-active="isActive" :tooltip="item.label" class="h-9">
                  <a :href="href" :aria-current="isActive ? 'page' : undefined" @click="event => { navigate(event); setOpenMobile(false) }">
                    <component :is="item.icon" aria-hidden="true" />
                    <span>{{ item.label }}</span>
                  </a>
                </SidebarMenuButton>
              </RouterLink>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroupContent>
      </SidebarGroup>
    </SidebarContent>
    <SidebarRail />
  </Sidebar>
</template>
