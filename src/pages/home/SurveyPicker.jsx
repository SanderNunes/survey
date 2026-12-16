import { createElement, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ChevronRight, ClipboardList, Users, Store, Wifi, WifiOff, BarChart3 } from "lucide-react";
import SyncStatusPanel from "@/components/SurveyWizard/SyncStatusPanel";
import LuandaSyncRunner from "@/hooks/LuandaSyncRunner";
import { LUANDA_SYNC_ENABLED } from "@/surveys/flags";
import { getDraftStore, getQueueStore } from "@/surveys/storage/luandaRuntime";
import { useSurveyOwner } from "@/hooks/useSurveyOwner";
import { getSurvey } from "@/surveys/registry";

const CARDS = [
  { type: "luanda_customer", to: "/home/survey/customer", Icon: Users, tile: "bg-primary/10 text-primary", ring: "hover:border-primary" },
  { type: "luanda_retail", to: "/home/survey/retail", Icon: Store, tile: "bg-amber-100 text-amber-700", ring: "hover:border-amber-500" },
];

function useOnline() {
  const [online, setOnline] = useState(typeof navigator === "undefined" ? true : navigator.onLine);
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, []);
  return online;
}

/** What is waiting on this device for the signed-in owner. Never blocks the picker: errors are ignored. */
function useWaiting(owner) {
  const [state, setState] = useState({ drafts: {}, pending: {} });
  useEffect(() => {
    if (!owner) return undefined;
    let alive = true;
    (async () => {
      const drafts = {};
      const pending = {};
      for (const c of CARDS) {
        try {
          const r = await getDraftStore().loadDraft(owner, getSurvey(c.type).config);
          drafts[c.type] = r.status === "ok";
        } catch {
          drafts[c.type] = false;
        }
      }
      try {
        for (const r of await getQueueStore().listOpen(owner)) pending[r.survey_type] = (pending[r.survey_type] || 0) + 1;
      } catch {
        /* ignore */
      }
      if (alive) setState({ drafts, pending });
    })();
    return () => {
      alive = false;
    };
  }, [owner]);
  return state;
}

export default function SurveyPicker({ onPrelaunch, owner: ownerProp }) {
  const hookOwner = useSurveyOwner();
  const owner = ownerProp ?? hookOwner;
  const { t } = useTranslation();
  const online = useOnline();
  const { drafts, pending } = useWaiting(owner);
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-blue-100 py-6 px-4">
      <div className="max-w-2xl mx-auto space-y-5">
        <header className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-gray-800">{t("luanda.picker.heading")}</h1>
            {owner?.displayName && <p className="text-sm text-gray-600">{t("luanda.picker.hello", { name: owner.displayName })}</p>}
          </div>
          <span
            className={`shrink-0 inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium ${online ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}`}
          >
            {online ? <Wifi className="w-3.5 h-3.5" aria-hidden="true" /> : <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />}
            {online ? t("luanda.wizard.online") : t("luanda.wizard.offline")}
          </span>
        </header>

        <div className="space-y-3">
          {CARDS.map(({ type, to, Icon: CardIcon, tile, ring }) => {
            const key = type === "luanda_customer" ? "customer" : "retail";
            const hasDraft = drafts[type];
            const count = pending[type] || 0;
            return (
              <Link
                key={type}
                to={to}
                className={`flex items-center gap-4 min-h-[88px] bg-white rounded-2xl shadow-md p-4 border-2 border-transparent ${ring} active:scale-[0.99] focus:outline-none focus-visible:ring-2 focus-visible:ring-primary transition`}
              >
                <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-xl ${tile}`}>
                  {createElement(CardIcon, { className: "w-7 h-7", "aria-hidden": true })}
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-lg font-semibold text-gray-800">{t(`luanda.picker.${key}Title`)}</span>
                  <span className="block text-sm text-gray-600">{t(`luanda.picker.${key}Desc`)}</span>
                  <span className="mt-1 flex flex-wrap gap-2">
                    {hasDraft && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">{t("luanda.picker.inProgress")}</span>
                    )}
                    {count > 0 && (
                      <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-800">{t("luanda.picker.pending", { count })}</span>
                    )}
                  </span>
                </span>
                <span className="flex items-center gap-1 text-sm font-medium text-primary shrink-0">
                  {hasDraft ? t("luanda.picker.resume") : t("luanda.picker.start")}
                  <ChevronRight className="w-5 h-5" aria-hidden="true" />
                </span>
              </Link>
            );
          })}
        </div>

        {owner && (
          <section aria-label={t("luanda.picker.sync")} className="space-y-2">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">{t("luanda.picker.sync")}</h2>
            {LUANDA_SYNC_ENABLED && <LuandaSyncRunner owner={owner} />}
            <SyncStatusPanel owner={owner} />
          </section>
        )}

        <section aria-label={t("luanda.picker.others")} className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">{t("luanda.picker.others")}</h2>
          <button
            type="button"
            onClick={onPrelaunch}
            className="flex w-full items-center gap-3 rounded-xl border border-gray-300 bg-white/70 p-3 text-left hover:bg-white"
          >
            <ClipboardList className="w-5 h-5 text-gray-500" aria-hidden="true" />
            <span className="flex-1">
              <span className="block text-sm font-medium text-gray-800">{t("luanda.picker.prelaunchTitle")}</span>
              <span className="block text-xs text-gray-600">{t("luanda.picker.prelaunchDesc")}</span>
            </span>
            <ChevronRight className="w-4 h-4 text-gray-400" aria-hidden="true" />
          </button>
          <Link to="/home/survey/quality" className="flex items-center gap-3 rounded-xl border border-gray-300 bg-white/70 p-3 hover:bg-white">
            <BarChart3 className="w-5 h-5 text-gray-500" aria-hidden="true" />
            <span className="flex-1">
              <span className="block text-sm font-medium text-gray-800">{t("luanda.quality.title")}</span>
              <span className="block text-xs text-gray-600">{t("luanda.picker.adminOnly")}</span>
            </span>
            <ChevronRight className="w-4 h-4 text-gray-400" aria-hidden="true" />
          </Link>
        </section>
      </div>
    </div>
  );
}
