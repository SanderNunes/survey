// Creates the Luanda SharePoint lists from the generated schema.
//
// DANGEROUS BY DESIGN: never imported by app code. A human runs it against a
// NON-PRODUCTION site. It refuses unless BOTH an explicit `confirmNonProd`
// argument and the build flag VITE_LUANDA_ALLOW_PROVISIONING are set.

import { customerSurveyConfig } from '@/config/luandaCustomerSurvey';
import { retailSurveyConfig } from '@/config/luandaRetailSurvey';
import {
  buildSchema, CAMPAIGN_COLUMNS, CAMPAIGN_LIST,
} from './schema.js';

export class ProvisioningRefused extends Error {}

const allowFlag = () => import.meta.env?.VITE_LUANDA_ALLOW_PROVISIONING === 'true';

async function addColumn(list, c) {
  switch (c.kind) {
    case 'text': return list.fields.addText(c.name, { MaxLength: 255 });
    case 'note': return list.fields.addMultilineText(c.name, { NumberOfLines: 6, RichText: false });
    case 'number': return list.fields.addNumber(c.name);
    case 'datetime': return list.fields.addDateTime(c.name);
    case 'boolean': return list.fields.addBoolean(c.name);
    case 'choice': return list.fields.addChoice(c.name, { Choices: c.choices });
    case 'multichoice': return list.fields.addMultiChoice(c.name, { Choices: c.choices });
    default: throw new Error(`unknown column kind ${c.kind}`);
  }
}

async function ensureList(sp, name, columns, description, report) {
  const rep = { list: name, created: false, columns: [], errors: [] };
  try {
    await sp.web.lists.add(name, description, 100);
    rep.created = true;
  } catch (err) {
    if (!/already exists|já existe|409/i.test(`${err?.message} ${err?.status}`)) {
      rep.errors.push(String(err?.message || err));
      report.push(rep);
      return;
    }
  }
  const list = sp.web.lists.getByTitle(name);
  const existing = new Set((await list.fields.filter('Hidden eq false')()).map((f) => f.InternalName));
  for (const c of columns) {
    if (existing.has(c.name)) { rep.columns.push({ name: c.name, status: 'skipped' }); continue; }
    try {
      await addColumn(list, c);
      if (c.indexed || c.unique) await list.fields.getByInternalNameOrTitle(c.name).update({ Indexed: true, EnforceUniqueValues: !!c.unique });
      rep.columns.push({ name: c.name, status: 'created' });
    } catch (err) {
      rep.columns.push({ name: c.name, status: 'error' });
      rep.errors.push(`${c.name}: ${err?.message || err}`);
    }
  }
  report.push(rep);
}

/**
 * @param {{sp: object, confirmNonProd: boolean}} p
 * @returns {Promise<Array>} per-list report
 */
export async function createLuandaLists({ sp, confirmNonProd }) {
  if (confirmNonProd !== true) throw new ProvisioningRefused('confirmNonProd must be true: run against a non-production site only.');
  if (!allowFlag()) throw new ProvisioningRefused('VITE_LUANDA_ALLOW_PROVISIONING is not enabled.');
  if (!sp?.web) throw new ProvisioningRefused('SharePoint is not initialised.');
  const report = [];
  for (const cfg of [customerSurveyConfig, retailSurveyConfig]) {
    const schema = buildSchema(cfg);
    await ensureList(sp, schema.listName, schema.columns, `Luanda market survey (${cfg.type})`, report);
  }
  await ensureList(sp, CAMPAIGN_LIST, CAMPAIGN_COLUMNS, 'Luanda campaign configuration', report);
  // Photos are attachments of the survey items: nothing else to create. Attachments
  // must stay enabled on both survey lists (SharePoint default).
  return report;
}
