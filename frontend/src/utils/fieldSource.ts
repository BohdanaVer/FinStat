// Which systemKeys belong to which imported table type (matches REQUIRED_FIELDS_BY_TYPE in the import module).
const ROZ = new Set(['id_emz', 'report_year', 'report_month', 'package_code', 'service_code', 'treatment_duration', 'interventions_codes', 'main_diagnosis', 'stat_inclusion', 'report_inclusion', 'doctor_name', 'start_date', 'end_date', 'eso_date']);
const ZVIT = new Set(['id_emz', 'package_code', 'service_code', 'doctor_name', 'report_payable_amount']);
const PER = new Set(['id_emz_ref', 'report_year', 'report_month', 'amount', 'package_code', 'service_code', 'reason']);

/** Boolean core fields (MedicalCase.statInclusion / reportInclusion) — usable directly as a condition. */
export const BOOLEAN_FIELDS = new Set(['stat_inclusion', 'report_inclusion']);

/** Human "розшифровка/звіт/перерахунок" tag for a dictionary field, based on which import file(s) it appears in. */
export function fieldSource(key: string): string {
  const r = ROZ.has(key), z = ZVIT.has(key), p = PER.has(key);
  return [r && 'розшифровка', z && 'звіт', p && 'перерахунок'].filter(Boolean).join(', ');
}
