import type { LucideIcon } from "lucide-react";
import { Activity, Archive, Facebook, LayoutDashboard, ScanSearch, Settings, UsersRound, History } from "lucide-react";
import type { PageId } from "../types";

export const navigation: { id: PageId; label: string; icon: LucideIcon }[] = [
  { id: "dashboard", label: "Tổng quan", icon: LayoutDashboard },
  { id: "sources", label: "Nguồn Facebook", icon: Facebook },
  { id: "extractor", label: "Bộ trích xuất", icon: ScanSearch },
  { id: "records", label: "Kho dữ liệu", icon: Archive },
  { id: "activity", label: "Lịch sử hoạt động", icon: Activity },
  { id: "scanner", label: "Máy quét", icon: ScanSearch },
  { id: "people", label: "Cơ sở người dùng", icon: UsersRound },
  { id: "scan-history", label: "Lịch sử quét", icon: History },
  { id: "settings", label: "Cài đặt", icon: Settings }
];
