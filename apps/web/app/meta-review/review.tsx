"use client";
import MediaBuyerTab from "../admin/media-buyer-tab";
import { AdminLocaleProvider, AdminLanguageSelect } from "../admin/admin-locale";
export function MediaReview() {
  return (
    <AdminLocaleProvider>
      <AdminLanguageSelect />
      <MediaBuyerTab demonstration />
    </AdminLocaleProvider>
  );
}
