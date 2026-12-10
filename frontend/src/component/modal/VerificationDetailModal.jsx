import { useEffect } from "react"
import {
  Camera, CalendarCheck2, CalendarDays, CheckCircle2, CircleAlert, Clock3,
  FileText, Hash, ShieldCheck, UserRound, X, XCircle,
} from "lucide-react"

// Full class strings so Tailwind can detect them
const STATUS_META = {
  pending: {
    label: "Pending review",
    message: "Your documents are being reviewed. This usually takes 2–3 business days.",
    Icon: Clock3,
    text: "text-amber-600",
    tint: "bg-amber-500/15",
    border: "border-amber-500/30",
    ring: "ring-amber-500/40",
  },
  approved: {
    label: "Verified",
    message: "Your farmer verification has been approved.",
    Icon: CheckCircle2,
    text: "text-green-700",
    tint: "bg-green-600/15",
    border: "border-green-600/30",
    ring: "ring-green-600/40",
  },
  rejected: {
    label: "Needs resubmission",
    message: "Your submission was rejected. Check the reviewer remarks below.",
    Icon: XCircle,
    text: "text-red-700",
    tint: "bg-red-600/15",
    border: "border-red-600/30",
    ring: "ring-red-600/40",
  },
}

const LINE = "border-[rgba(127,127,127,0.25)]"
const SOFT = "bg-[rgba(127,127,127,0.08)]"

function formatDate(value) {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  return date.toLocaleDateString("en-PH", { year: "numeric", month: "long", day: "numeric" })
}

function getFullName(v) {
  return [v.firstName, v.middleName, v.lastName, v.suffix].filter(Boolean).join(" ")
}

function getInitials(v) {
  return `${v.firstName?.[0] || ""}${v.lastName?.[0] || ""}`.toUpperCase() || "F"
}

function InfoTile({ icon: Icon, label, value, meta }) {
  return (
    <div className={`flex min-w-0 items-center gap-3 rounded-xl border p-3 ${LINE} ${SOFT}`}>
      <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${meta.tint} ${meta.text}`}>
        <Icon size={15} aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="text-[11px] opacity-60">{label}</p>
        <p className="break-words text-sm font-semibold leading-tight">{value}</p>
      </div>
    </div>
  )
}

function FileRow({ icon: Icon, label, uploaded }) {
  return (
    <li className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 ${LINE}`}>
      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-[10px] ${SOFT}`}>
        <Icon size={16} aria-hidden="true" />
      </span>
      <span className="flex-1 text-sm font-semibold">{label}</span>
      <span
        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${
          uploaded ? "bg-green-600/15 text-green-700" : "bg-red-600/15 text-red-700"
        }`}
      >
        {uploaded ? <CheckCircle2 size={13} aria-hidden="true" /> : <CircleAlert size={13} aria-hidden="true" />}
        {uploaded ? "Uploaded" : "Missing"}
      </span>
    </li>
  )
}

function Remarks({ remarks, meta, tone }) {
  const toneClasses = tone === "error"
    ? "border-l-red-600 bg-red-600/10"
    : `${meta.border.replace("border-", "border-l-")} ${SOFT}`
  return (
    <div className={`flex gap-2.5 rounded-xl border-l-4 p-3 text-sm ${toneClasses}`} role="note">
      <CircleAlert size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
      <div>
        <p className="text-[13px] font-bold">Reviewer remarks</p>
        <p className="mt-0.5 break-words leading-snug opacity-90">{remarks}</p>
      </div>
    </div>
  )
}

function VerificationDetailsModal({ verification, loading, error, onClose, onRetry, onResubmit }) {
  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === "Escape") onClose()
    }
    document.addEventListener("keydown", handleKeyDown)
    return () => document.removeEventListener("keydown", handleKeyDown)
  }, [onClose])

  const status = verification?.status
  const meta = STATUS_META[status] || STATUS_META.pending
  const StatusIcon = meta.Icon

  return (
    <div
      className="settings-logout-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        className="settings-logout-modal !flex max-h-[calc(100vh-48px)] w-[min(480px,calc(100vw-32px))] !max-w-none flex-col overflow-hidden !p-0 text-left"
        role="dialog"
        aria-modal="true"
        aria-labelledby="verification-modal-title"
        aria-busy={loading}
      >
        {/* Header */}
        <header className={`flex items-center gap-3 border-b px-5 py-4 ${LINE}`}>
          <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${meta.tint} ${meta.text}`}>
            <ShieldCheck size={20} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="verification-modal-title" className="m-0 text-base font-bold leading-tight">RSBSA Verification</h2>
            <p className="mt-0.5 text-xs opacity-60">Details you submitted for review</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-8 w-8 place-items-center rounded-lg opacity-70 transition hover:bg-[rgba(127,127,127,0.15)] hover:opacity-100"
          >
            <X size={16} />
          </button>
        </header>

        {/* Body */}
        <div className="flex flex-col gap-4 overflow-y-auto p-5">
          {loading && <p className="py-6 text-center text-sm opacity-70" role="status">Loading your submission…</p>}

          {!loading && error && (
            <div className="settings-form-error" role="alert">
              {error}
              <button type="button" className="settings-outline-button" onClick={onRetry}>Try again</button>
            </div>
          )}

          {!loading && !error && verification && (
            <>
              <div className={`flex items-center gap-3 rounded-2xl border px-3.5 py-3 ${meta.tint} ${meta.border}`}>
                <span className={`shrink-0 ${meta.text}`}><StatusIcon size={20} aria-hidden="true" /></span>
                <div>
                  <p className={`text-[15px] font-bold ${meta.text}`}>{meta.label}</p>
                  <p className="mt-0.5 text-[13px] opacity-85">{meta.message}</p>
                </div>
              </div>

              {status === "rejected" && (
                <Remarks
                  remarks={verification.remarks || "No reviewer remarks were provided."}
                  meta={meta}
                  tone="error"
                />
              )}

              <div className="flex items-center gap-3.5">
                <span
                  className={`grid h-[52px] w-[52px] shrink-0 place-items-center rounded-full text-base font-bold tracking-wide ring-2 ring-inset ${meta.tint} ${meta.text} ${meta.ring}`}
                  aria-hidden="true"
                >
                  {getInitials(verification)}
                </span>
                <div className="min-w-0">
                  <h3 className="m-0 break-words text-base font-bold leading-snug">{getFullName(verification)}</h3>
                  <p className="mt-0.5 text-xs opacity-60">Farmer applicant</p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <InfoTile meta={meta} icon={Hash} label="RSBSA number" value={verification.rsbsaRegistration || "—"} />
                <InfoTile meta={meta} icon={UserRound} label="Age" value={verification.age ?? "—"} />
                <InfoTile meta={meta} icon={CalendarDays} label="Submitted on" value={formatDate(verification.submittedAt)} />
                <InfoTile meta={meta} icon={CalendarCheck2} label="Reviewed on" value={formatDate(verification.reviewedAt)} />
              </div>

              <div>
                <h4 className="mb-2 text-[11px] font-bold uppercase tracking-widest opacity-60">Submitted files</h4>
                <ul className="m-0 flex list-none flex-col gap-2 p-0">
                  <FileRow icon={FileText} label="Supporting document" uploaded={verification.hasSupportingDocument} />
                  <FileRow icon={Camera} label="Face photo" uploaded={verification.hasFacePhoto} />
                </ul>
              </div>

              {status === "approved" && verification.remarks && (
                <Remarks remarks={verification.remarks} meta={meta} tone="note" />
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <footer className={`flex justify-end gap-2 border-t px-5 py-3 ${LINE}`}>
          {status === "rejected" && (
            <button type="button" className="settings-save-button" onClick={onResubmit}>
              Resubmit verification
            </button>
          )}
          <button type="button" className="settings-cancel-button" onClick={onClose} autoFocus>
            Close
          </button>
        </footer>
      </section>
    </div>
  )
}

export default VerificationDetailsModal