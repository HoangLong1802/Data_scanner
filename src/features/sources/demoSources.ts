export type DemoSourceType = "Trang" | "Khác";
export type DemoConnectionStatus = "Chưa kết nối";

export type DemoSource = {
  id: string;
  name: string;
  sourceType: DemoSourceType;
  connectionStatus: DemoConnectionStatus;
  lastSynchronizedAt: null;
  description: string;
};

export const demoSources: DemoSource[] = [
  { id: "demo-page-01", name: "Trang mẫu 01", sourceType: "Trang", connectionStatus: "Chưa kết nối", lastSynchronizedAt: null, description: "Nguồn dữ liệu mẫu để minh họa cách hiển thị danh sách." },
  { id: "demo-page-02", name: "Trang mẫu 02", sourceType: "Trang", connectionStatus: "Chưa kết nối", lastSynchronizedAt: null, description: "Dữ liệu giao diện DEMO, không đại diện cho Trang Facebook thật." },
  { id: "demo-source-03", name: "Nguồn minh họa 03", sourceType: "Khác", connectionStatus: "Chưa kết nối", lastSynchronizedAt: null, description: "Nguồn minh họa, không kết nối và không đồng bộ với Facebook." }
];
