<script setup lang="ts">
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import WorkspaceSidebar from "@/components/WorkspaceSidebar.vue";
</script>

<template>
  <SidebarProvider class="[--sidebar-width:14rem]">
    <WorkspaceSidebar />
    <SidebarInset class="min-w-0">
      <div class="mx-auto w-full max-w-[86rem] px-4 py-6 sm:px-6 lg:px-7 lg:py-7">
        <RouterView />
      </div>
    </SidebarInset>
  </SidebarProvider>
</template>
