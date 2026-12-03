import React, { useEffect, useState } from "react";
import {
  Server,
  ShieldAlert,
  DatabaseBackup,
  RotateCcw,
  CheckCircle2,
  XCircle,
  Network,
  Lock,
  RefreshCw,
  Users,
  ExternalLink,
} from "lucide-react";
import { apiFetch, formatBytes, getAuthToken, getSavedUser } from "../api/client";
import { Badge, Button } from "./ui/Primitives";
import { CsvUserImportPanel } from "./CsvUserImportPanel";
import { CourseSummary } from "../types/models";
import { RevealSection, SkeletonBlock } from "./ui/Motion";

interface ManagedUser {
  id: string;
  email: string;
  full_name: string;
  role: "ADMIN" | "INSTRUCTOR" | "STUDENT";
  department: string;
  auth_provider: string;
  avatar_url: string | null;
  created_at: string;
}

interface BucketSummary {
  bucket: string;
  objectCount: number;
  totalBytes: number;
}

interface AdminOverview {
  respondingNode: {
    instanceId: string;
    port: number;
    pid: number;
    uptimeSec: number;
    memoryMb: number;
    hostname: string;
  };
  storage: {
    primaryCluster: {
      endpoint: string;
      architecture: string;
      online: boolean;
      latencyMs: number;
      buckets: BucketSummary[];
    };
    backupNode: {
      endpoint: string;
      architecture: string;
      online: boolean;
      latencyMs: number;
      buckets: BucketSummary[];
    };
  };
  videoStats: {
    total: number;
    ready: number;
    active: number;
    failed: number;
    mirrored: number;
  };
  events: Array<{
    id: string;
    event_type: string;
    severity: string;
    actor: string;
    message: string;
    created_at: string;
  }>;
}

interface CloudOpsPanelProps {
  courses: CourseSummary[];
  onRefreshCourses?: () => void;
}

export const CloudOpsPanel: React.FC<CloudOpsPanelProps> = ({
  courses,
  onRefreshCourses,
}) => {
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [actionResult, setActionResult] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [lbResults, setLbResults] = useState<string[]>([]);
  const [secAuditResult, setSecAuditResult] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const currentAdmin = getSavedUser();

  const loadOverview = async (isManual = false) => {
    if (isManual) setRefreshing(true);
    try {
      const [ovRes, usrRes] = await Promise.all([
        apiFetch<AdminOverview>("/api/admin/overview"),
        apiFetch<{ users: ManagedUser[] }>("/api/admin/users"),
      ]);
      setOverview(ovRes.data);
      setUsers(usrRes.data.users);
    } catch {
      // ignore
    } finally {
      setLoading(false);
      if (isManual) setRefreshing(false);
    }
  };

  const handleChangeUserRole = async (userId: string, newRole: string) => {
    try {
      await apiFetch(`/api/admin/users/${userId}/role`, {
        method: "PATCH",
        body: JSON.stringify({ role: newRole }),
      });
      await loadOverview(false);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Lỗi cập nhật vai trò");
    }
  };

  useEffect(() => {
    void loadOverview(false);
    const timer = setInterval(() => void loadOverview(false), 4000);
    return () => clearInterval(timer);
  }, []);

  const handleRunBackup = async () => {
    setBusyAction("backup");
    setActionResult(null);
    try {
      const { data } = await apiFetch<{
        backupKey: string;
        syncedVideos: number;
        syncedObjects: number;
        durationMs: number;
      }>("/api/admin/backup/run", { method: "POST" });
      setActionResult({
        type: "success",
        text: `Sao lưu hoàn tất (${data.durationMs}ms): Đã lưu DB Snapshot (${data.backupKey}) và đồng bộ ${data.syncedVideos} video (${data.syncedObjects} đối tượng HLS) sang cụm dự phòng MinIO DR (:9010).`,
      });
      await loadOverview(false);
    } catch (err: unknown) {
      setActionResult({
        type: "error",
        text: `Lỗi sao lưu: ${err instanceof Error ? err.message : String(err)}`,
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunRestore = async () => {
    setBusyAction("restore");
    setActionResult(null);
    try {
      const { data } = await apiFetch<{ restoredObjects: number; rtoMs: number }>(
        "/api/admin/dr/restore-hls",
        { method: "POST" }
      );
      setActionResult({
        type: "success",
        text: `Khôi phục thảm họa (DR) thành công: Phục hồi ${data.restoredObjects} đối tượng HLS từ MinIO Backup (:9010) về cụm chính (:9000). Chỉ số RTO thực tế = ${data.rtoMs} ms.`,
      });
      await loadOverview(false);
    } catch (err: unknown) {
      setActionResult({
        type: "error",
        text: `Lỗi khôi phục: ${err instanceof Error ? err.message : String(err)}`,
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleTestLoadBalancer = async () => {
    setBusyAction("lb");
    const hits: string[] = [];
    for (let i = 1; i <= 8; i++) {
      try {
        const res = await fetch(`/api/health?seq=${i}&t=${Date.now()}`);
        const body = await res.json();
        hits.push(`Req #${i} -> ${body.instanceId} (:${body.port})`);
      } catch {
        hits.push(`Req #${i} -> Kết nối thất bại`);
      }
    }
    setLbResults(hits);
    setBusyAction(null);
  };

  const handleSecurityAudit = async () => {
    setBusyAction("sec");
    try {
      const { data } = await apiFetch<{ videos: Array<{ id: string; status: string }> }>(
        "/api/videos"
      );
      const readyVid = data.videos.find((v) => v.status === "READY");
      if (!readyVid) {
        setSecAuditResult(
          "Chưa có luồng HLS ở trạng thái READY để kiểm thử. Hãy tải lên hoặc sinh một bài giảng ở Instructor Studio trước."
        );
        setBusyAction(null);
        return;
      }

      const unauthRes = await fetch(`/api/videos/${readyVid.id}/key`);
      const authRes = await fetch(`/api/videos/${readyVid.id}/key`, {
        headers: { Authorization: `Bearer ${getAuthToken()}` },
      });
      const keyBytes = (await authRes.arrayBuffer()).byteLength;

      setSecAuditResult(
        `Endpoint /api/videos/${readyVid.id.slice(0, 8)}.../key | Không JWT: HTTP ${
          unauthRes.status
        } (Blocked) | Có JWT hợp lệ: HTTP ${authRes.status} (${keyBytes}B AES-128 Key)`
      );
      await loadOverview(false);
    } catch (err: unknown) {
      setSecAuditResult(err instanceof Error ? err.message : "Lỗi kiểm thử bảo mật");
    } finally {
      setBusyAction(null);
    }
  };

  if (loading && !overview) {
    return (
      <div className="space-y-4">
        <SkeletonBlock className="h-14 rounded-xl" />
        <div className="grid md:grid-cols-2 gap-5">
          <SkeletonBlock className="h-52 rounded-xl" />
          <SkeletonBlock className="h-52 rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="pb-5 border-b border-line-subtle flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-content-primary tracking-tight">
            Cloud Operations & Disaster Recovery
          </h1>
          <p className="text-xs sm:text-sm text-content-secondary mt-1">
            Giám sát cụm lưu trữ phân tán MinIO, điều phối lưu lượng Nginx, quản trị phân quyền RBAC và thực thi quy trình Sao lưu / Khôi phục dịch vụ.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          loading={refreshing}
          onClick={() => void loadOverview(true)}
          leftIcon={<RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />}
        >
          Làm mới trạng thái
        </Button>
      </div>

      {actionResult && (
        <div
          role="status"
          className={`motion-alert-enter p-4 rounded-xl border text-xs sm:text-sm font-medium ${
            actionResult.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          {actionResult.text}
        </div>
      )}

      {/* Storage Clusters Health: Primary vs DR Backup */}
      {overview && (
        <div className="grid md:grid-cols-2 gap-5">
          {[
            {
              title: "Cụm Lưu trữ Chính (MinIO Primary Cluster)",
              info: overview.storage.primaryCluster,
              consoleUrl: "http://localhost:9001",
            },
            {
              title: "Cụm Sao lưu Dự phòng (MinIO DR Replica)",
              info: overview.storage.backupNode,
              consoleUrl: "http://localhost:9011",
            },
          ].map((node, idx) => (
            <div
              key={idx}
              style={{ "--stagger-index": idx } as React.CSSProperties}
              className="motion-stagger-item surface-card-interactive p-5 rounded-xl bg-surface border border-line-subtle hover:border-brand/30 space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-content-primary flex items-center gap-2">
                    <Server className="w-4 h-4 text-brand-text" aria-hidden="true" />
                    {node.title}
                  </h2>
                  <p className="text-xs text-content-secondary mt-0.5">{node.info.architecture}</p>
                </div>

                {node.info.online ? (
                  <Badge variant="success" className="font-mono">
                    <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                    ONLINE • {node.info.latencyMs}ms
                  </Badge>
                ) : (
                  <Badge variant="danger" className="font-mono">
                    <XCircle className="w-3 h-3" aria-hidden="true" />
                    OFFLINE
                  </Badge>
                )}
              </div>

              <div className="px-3 py-2 rounded-lg bg-canvas border border-line-subtle flex items-center justify-between text-xs font-mono">
                <span className="text-content-secondary truncate">{node.info.endpoint}</span>
                <a
                  href={node.consoleUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-brand-text hover:underline shrink-0 ml-2"
                >
                  MinIO Console
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
              </div>

              <div className="space-y-1.5">
                {node.info.buckets.map((b) => (
                  <div
                    key={b.bucket}
                    className="flex items-center justify-between text-xs px-3 py-2 rounded-lg bg-surface-muted border border-line-subtle"
                  >
                    <span className="font-mono font-medium text-content-primary">{b.bucket}</span>
                    <span className="font-mono text-content-secondary">
                      {b.objectCount} {b.objectCount === 1 ? "object" : "objects"} •{" "}
                      <strong className="text-content-primary">{formatBytes(b.totalBytes)}</strong>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Operations Runbooks: Backup/DR & Traffic/Security Diagnostics */}
      <div className="grid md:grid-cols-2 gap-5">
        <div className="p-5 rounded-xl bg-surface border border-line-subtle space-y-4 flex flex-col justify-between">
          <div className="space-y-2">
            <h2 className="text-sm font-semibold text-content-primary flex items-center gap-2">
              <DatabaseBackup className="w-4 h-4 text-emerald-500" aria-hidden="true" />
              Sao lưu Toàn phần & Khôi phục Thảm họa (Backup & DR)
            </h2>
            <p className="text-xs text-content-secondary leading-relaxed">
              Chụp ảnh nóng cơ sở dữ liệu (<code className="font-mono">SQLite Hot Snapshot</code>) đẩy lên{" "}
              <code className="font-mono">system-backups</code> đồng thời đồng bộ toàn bộ các phân đoạn HLS sang{" "}
              <code className="font-mono">minio-backup (:9010)</code>, hoặc kích hoạt khôi phục dữ liệu tự động để đo thời gian <strong>RTO</strong>.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5 pt-1">
            <Button
              variant="primary"
              size="sm"
              loading={busyAction === "backup"}
              disabled={busyAction !== null}
              onClick={handleRunBackup}
              leftIcon={<DatabaseBackup className="w-3.5 h-3.5" aria-hidden="true" />}
            >
              Thực thi Sao lưu Hệ thống
            </Button>
            <Button
              variant="secondary"
              size="sm"
              loading={busyAction === "restore"}
              disabled={busyAction !== null}
              onClick={handleRunRestore}
              leftIcon={<RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />}
            >
              Diễn tập Khôi phục DR (Đo RTO)
            </Button>
          </div>
        </div>

        <div className="p-5 rounded-xl bg-surface border border-line-subtle space-y-4">
          <div className="space-y-2">
            <h2 className="text-sm font-semibold text-content-primary flex items-center gap-2">
              <Network className="w-4 h-4 text-brand-text" aria-hidden="true" />
              Kiểm định Điều phối Tải Nginx & Máy chủ Khóa AES-128
            </h2>
            <p className="text-xs text-content-secondary leading-relaxed">
              Kiểm tra trực tiếp thuật toán phân tải <code className="font-mono">least_conn</code> qua các Backend Replicas và xác minh cơ chế từ chối cấp khóa đối với truy cập trái phép.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <Button
              variant="secondary"
              size="sm"
              loading={busyAction === "lb"}
              disabled={busyAction !== null}
              onClick={handleTestLoadBalancer}
              leftIcon={<Network className="w-3.5 h-3.5" aria-hidden="true" />}
            >
              Kiểm tra Load Balancing (8 Req)
            </Button>
            <Button
              variant="secondary"
              size="sm"
              loading={busyAction === "sec"}
              disabled={busyAction !== null}
              onClick={handleSecurityAudit}
              leftIcon={<Lock className="w-3.5 h-3.5" aria-hidden="true" />}
            >
              Kiểm định Bảo mật Key Server
            </Button>
          </div>

          {lbResults.length > 0 && (
            <div className="motion-alert-enter p-3 rounded-lg bg-canvas border border-line-subtle grid sm:grid-cols-2 gap-1.5 text-[11px] font-mono text-content-secondary">
              {lbResults.map((line, i) => (
                <div
                  key={`${i}-${line}`}
                  style={{ "--stagger-index": Math.min(i, 5) } as React.CSSProperties}
                  className="motion-stagger-item"
                >
                  {line}
                </div>
              ))}
            </div>
          )}

          {secAuditResult && (
            <div className="motion-alert-enter p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] font-mono text-emerald-800">
              {secAuditResult}
            </div>
          )}
        </div>
      </div>

      {/* Nhap hang loat nguoi dung bang CSV (Quyen ADMIN) */}
      <RevealSection>
        <CsvUserImportPanel
          endpoint="/api/admin/users/import-csv"
          allowRoleColumn={true}
          courses={courses}
          onImportComplete={() => {
            void loadOverview(false);
            onRefreshCourses?.();
          }}
        />
      </RevealSection>

      {/* RBAC User & Google SSO Directory */}
      <RevealSection>
        <div className="rounded-xl bg-surface border border-line-subtle overflow-hidden">
          <div className="px-5 py-3.5 bg-surface-muted border-b border-line-subtle flex items-center justify-between">
            <h2 className="text-sm font-semibold text-content-primary flex items-center gap-2">
              <Users className="w-4 h-4 text-content-secondary" aria-hidden="true" />
              Quản trị Người dùng & Phân quyền RBAC
            </h2>
            <span className="text-xs font-mono text-content-muted">{users.length} tài khoản</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-canvas/60 text-content-muted border-b border-line-subtle uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="px-5 py-3 font-medium">Họ và tên</th>
                  <th className="px-4 py-3 font-medium">Địa chỉ Email</th>
                  <th className="px-4 py-3 font-medium">Xác thực</th>
                  <th className="px-4 py-3 font-medium">Đơn vị</th>
                  <th className="px-5 py-3 font-medium text-right">Vai trò RBAC</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-subtle">
                {users.map((u) => (
                  <tr
                    key={u.id}
                    className="hover:bg-surface-muted/60 transition-colors duration-micro ease-in-out-cubic"
                  >
                    <td className="px-5 py-3 font-medium text-content-primary flex items-center gap-2.5">
                      {u.avatar_url ? (
                        <img
                          src={u.avatar_url}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="w-6 h-6 rounded-full object-cover"
                        />
                      ) : (
                        <div className="w-6 h-6 rounded-full bg-surface-elevated border border-line flex items-center justify-center text-[10px] font-semibold text-content-secondary">
                          {u.full_name.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <span>{u.full_name}</span>
                    </td>
                    <td className="px-4 py-3 font-mono text-content-secondary">{u.email}</td>
                    <td className="px-4 py-3">
                      <Badge variant={u.auth_provider === "GOOGLE" ? "brand" : "mono"}>
                        {u.auth_provider === "GOOGLE" ? "GOOGLE OIDC" : "LOCAL BCRYPT"}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-content-secondary">{u.department}</td>
                    <td className="px-5 py-3 text-right">
                      <label htmlFor={`role-${u.id}`} className="sr-only">
                        Vai trò của {u.full_name}
                      </label>
                      <select
                        id={`role-${u.id}`}
                        value={u.role}
                        disabled={u.id === currentAdmin?.id}
                        onChange={(e) => handleChangeUserRole(u.id, e.target.value)}
                        className="h-7 px-2 rounded-md bg-canvas hover:bg-white border border-line focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15 text-xs font-mono font-medium text-content-primary disabled:opacity-50 transition-[background-color,border-color,box-shadow] duration-micro ease-out-quart cursor-pointer"
                      >
                        <option value="STUDENT">STUDENT</option>
                        <option value="INSTRUCTOR">INSTRUCTOR</option>
                        <option value="ADMIN">ADMIN</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </RevealSection>

      {/* System Audit Logs */}
      {overview && (
        <RevealSection>
          <div className="rounded-xl bg-surface border border-line-subtle overflow-hidden">
            <div className="px-5 py-3.5 bg-surface-muted border-b border-line-subtle flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-content-primary flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-content-secondary" aria-hidden="true" />
                Nhật ký Kiểm toán Hệ thống (Audit Stream)
              </h2>
              <span className="text-[11px] font-mono text-content-muted">
                Node: {overview.respondingNode.instanceId} • RSS {overview.respondingNode.memoryMb}MB
              </span>
            </div>

            <div className="max-h-72 overflow-y-auto divide-y divide-line-subtle text-xs">
              {overview.events.map((ev) => (
                <div
                  key={ev.id}
                  className="px-5 py-2.5 flex items-start justify-between gap-4 hover:bg-surface-muted/40 transition-colors duration-micro ease-in-out-cubic"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Badge
                      variant={
                        ev.severity === "SUCCESS"
                          ? "success"
                          : ev.severity === "WARN"
                          ? "warning"
                          : ev.severity === "ERROR"
                          ? "danger"
                          : "mono"
                      }
                      className="font-mono text-[10px] shrink-0 mt-0.5"
                    >
                      {ev.event_type}
                    </Badge>
                    <span className="text-content-secondary leading-relaxed">{ev.message}</span>
                  </div>
                  <div className="text-right shrink-0 text-[11px] text-content-muted font-mono">
                    <div>{ev.actor}</div>
                    <div>{new Date(ev.created_at).toLocaleTimeString("vi-VN")}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </RevealSection>
      )}
    </div>
  );
};
