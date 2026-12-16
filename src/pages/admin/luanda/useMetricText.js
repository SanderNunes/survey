import { useTranslation } from 'react-i18next';

export function useMetricText() {
  const { t } = useTranslation();
  const title = (m) => (m.title.key ? t(`luanda.admin.insights.metrics.${m.title.key}`) : `${m.title.number ? `P${m.title.number} · ` : ''}${m.title.text}`);
  const rowLabel = (r) => (r.labelKey ? t(`luanda.admin.insights.labels.${r.labelKey}`) : r.label);
  const eligibility = (m) => t(`luanda.admin.insights.elig.${m.eligibleKey}`);
  return { t, title, rowLabel, eligibility };
}
