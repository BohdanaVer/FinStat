package com.finstat.backend.import_excel;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.finstat.backend.import_excel.dto.*;
import jakarta.transaction.Transactional;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.*;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;

@Slf4j
@Service
@RequiredArgsConstructor
class ImportServiceImpl implements ImportService {

    private static final int PREVIEW_ROW_COUNT = 30;

    private static final List<DateTimeFormatter> ESO_DATE_FORMATTERS = List.of(
        DateTimeFormatter.ofPattern("dd.MM.yyyy HH:mm:ss"),
        DateTimeFormatter.ofPattern("d.M.yyyy HH:mm:ss"),
        DateTimeFormatter.ofPattern("dd.MM.yyyy HH:mm"),
        DateTimeFormatter.ofPattern("dd.MM.yyyy"),
        DateTimeFormatter.ofPattern("d.M.yyyy"),
        DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss"),
        DateTimeFormatter.ISO_LOCAL_DATE_TIME,
        DateTimeFormatter.ofPattern("yyyy-MM-dd")
    );

    private final ExcelParserService excelParser;
    private final MappingTriageService triageService;
    private final SplittingService splittingService;
    private final DiagnosisParserService diagnosisParser;
    private final DictionaryVariableRepository dictionaryRepo;
    private final TableTypeSettingsRepository tableTypeRepo;
    private final MappingRuleRepository mappingRuleRepo;
    private final MedicalCaseRepository medicalCaseRepo;
    private final CaseAdjustmentRepository adjustmentRepo;
    private final ObjectMapper objectMapper;

    @Override
    public PreviewResponse preview(MultipartFile file) {
        List<List<String>> rows = excelParser.getPreviewRows(file, PREVIEW_ROW_COUNT);
        int suggested = detectHeaderRow(rows);
        return new PreviewResponse(rows, suggested);
    }

    @Override
    public TriageResponse triage(MultipartFile file, Integer tableTypeId, int headerRowIndex) {
        List<String> headers = excelParser.extractHeaders(file, headerRowIndex);
        return triageService.triage(tableTypeId, headers);
    }

    @Override
    @Transactional
    public void saveMapping(MultipartFile file, SaveMappingRequest request) {
        TableTypeSettings tableType = tableTypeRepo.findById(request.tableTypeId())
                .orElseThrow(() -> new IllegalArgumentException("Невідомий тип звіту: " + request.tableTypeId()));

        upsertMappingRules(tableType, request.mappings());

        Map<String, String> typeByKey = new HashMap<>();
        dictionaryRepo.findAll().forEach(v -> typeByKey.put(v.getSystemKey(), v.getDataType()));

        List<Map<String, String>> rows = excelParser.parseFromRow(file, request.headerRowIndex());
        Map<String, String> reverseMap = buildReverseMap(request.mappings());

        boolean isAdjustment = TableTypeInitializer.CODE_PERERAKHUNOK.equals(tableType.getCode());

        for (Map<String, String> row : rows) {
            if (isAdjustment) {
                processAdjustmentRow(row, reverseMap, typeByKey);
            } else {
                processMedicalCaseRow(row, reverseMap, typeByKey);
            }
        }
    }

    @Override
    public List<TableTypeDto> getTableTypes() {
        return tableTypeRepo.findAll().stream()
                .map(t -> new TableTypeDto(t.getTableTypeId(), t.getName(), t.getCode()))
                .toList();
    }

    @Override
    public List<DictionaryVariableDto> getDictionary() {
        return dictionaryRepo.findAll().stream()
                .map(v -> new DictionaryVariableDto(v.getId(), v.getSystemKey(), v.getShortName(), v.getDataType()))
                .toList();
    }

    @Override
    @Transactional
    public DictionaryVariableDto createDictionaryVariable(CreateDictionaryVariableRequest request) {
        DictionaryVariable var = new DictionaryVariable();
        var.setSystemKey(generateSystemKey());
        var.setShortName(request.shortName());
        var.setDataType(request.dataType());
        DictionaryVariable saved = dictionaryRepo.save(var);
        return new DictionaryVariableDto(saved.getId(), saved.getSystemKey(), saved.getShortName(), saved.getDataType());
    }

    @Override
    public List<MappingRuleDto> getMappingRules(Integer tableTypeId) {
        return mappingRuleRepo.findAllByTableTypeSettings_TableTypeId(tableTypeId).stream()
                .map(r -> {
                    String shortName = dictionaryRepo.findBySystemKey(r.getSystemKey())
                            .map(DictionaryVariable::getShortName)
                            .orElse(r.getSystemKey());
                    return new MappingRuleDto(r.getId(), r.getRawExcelHeader(), r.getSystemKey(), shortName);
                })
                .toList();
    }

    @Override
    @Transactional
    public void deleteMappingRule(UUID id) {
        mappingRuleRepo.deleteById(id);
    }

    private static final Map<String, String> ALLOWED_SORT_FIELDS = Map.of(
        "reportYear", "reportYear",
        "reportMonth", "reportMonth",
        "doctorName", "doctorName",
        "packageCode", "packageCode",
        "reportPayableAmount", "reportPayableAmount",
        "esoDate", "esoDate"
    );

    @Override
    public MedicalCasePage getMedicalCases(MedicalCaseFilter filter, int page, int size, String sortBy, String sortDir) {
        Sort sort = Sort.by(
            "desc".equalsIgnoreCase(sortDir) ? Sort.Direction.DESC : Sort.Direction.ASC,
            ALLOWED_SORT_FIELDS.getOrDefault(sortBy, "reportYear")
        );
        Pageable pageable = PageRequest.of(page, size, sort);

        Specification<MedicalCase> spec = Specification
                .where(MedicalCaseSpecs.byYear(filter.year()))
                .and(MedicalCaseSpecs.byMonth(filter.month()))
                .and(MedicalCaseSpecs.byDoctorName(filter.doctorName()))
                .and(MedicalCaseSpecs.byPackageCode(filter.packageCode()))
                .and(MedicalCaseSpecs.byMainDiagnosis(filter.mainDiagnosis()));

        Page<MedicalCase> result = medicalCaseRepo.findAll(spec, pageable);
        List<MedicalCaseDto> content = result.getContent().stream()
                .map(c -> new MedicalCaseDto(
                        c.getId(), c.getIdEmz(), c.getReportYear(), c.getReportMonth(),
                        c.getPackageCode(), c.getServiceCode(), c.getTreatmentDuration(),
                        c.getInterventionsCodes(), c.getMainDiagnosis(), c.getDoctorName(),
                        c.getReportPayableAmount(), c.getEsoDate(), c.getDynamicData()
                ))
                .toList();

        return new MedicalCasePage(content, result.getTotalElements(), result.getTotalPages(), page, size);
    }

    // --- Private: Medical Case row (Розшифровка / Звіт) ---

    private void processMedicalCaseRow(Map<String, String> row, Map<String, String> reverseMap, Map<String, String> typeByKey) {
        Map<String, Object> dynamicData = new HashMap<>();
        String idEmz = null;
        Integer reportYear = null;
        Integer reportMonth = null;
        String packageCode = null;
        String serviceCode = null;
        Integer treatmentDuration = null;
        String[] interventionsCodes = null;
        String mainDiagnosis = null;
        String statInclusion = null;
        String reportInclusion = null;
        String doctorName = null;
        LocalDateTime startDate = null;
        LocalDateTime endDate = null;
        BigDecimal reportPayableAmount = null;
        LocalDateTime esoDate = null;

        for (Map.Entry<String, String> entry : row.entrySet()) {
            String systemKey = reverseMap.get(entry.getKey());
            String rawValue = entry.getValue();
            if (systemKey == null || systemKey.equals("IGNORE") || rawValue.isBlank()) continue;

            switch (systemKey) {
                case "id_emz" -> idEmz = rawValue;
                case "report_year" -> reportYear = parseIntSafe(rawValue);
                case "report_month" -> reportMonth = parseIntSafe(rawValue);
                case "package_code" -> {
                    packageCode = splittingService.firstToken(rawValue);
                    dynamicData.put("package_raw", rawValue.trim());
                }
                case "service_code" -> {
                    serviceCode = splittingService.firstToken(rawValue);
                    dynamicData.put("service_raw", rawValue.trim());
                }
                case "interventions_codes" -> {
                    SplittingService.SplitResult s = splittingService.splitCodesFromRaw(rawValue);
                    interventionsCodes = s.codes();
                    dynamicData.put("interventions_raw", s.rawText());
                }
                case "main_diagnosis" -> {
                    DiagnosisParserService.DiagnosisResult dr = diagnosisParser.parse(rawValue);
                    mainDiagnosis = dr.cleanCode();
                    dynamicData.put("main_diagnosis_raw", dr.rawText());
                }
                case "stat_inclusion" -> statInclusion = rawValue;
                case "report_inclusion" -> reportInclusion = rawValue;
                case "doctor_name" -> doctorName = rawValue;
                case "start_date" -> startDate = parseDateSafe(rawValue);
                case "end_date" -> endDate = parseDateSafe(rawValue);
                case "report_payable_amount" -> reportPayableAmount = parseDecimalSafe(rawValue);
                case "eso_date" -> {
                    LocalDateTime parsed = parseEsoDate(rawValue);
                    if (parsed != null) {
                        esoDate = parsed;
                    } else {
                        dynamicData.put("eso_date_error", rawValue);
                        log.warn("Не вдалося розпарсити eso_date: '{}'", rawValue);
                    }
                }
                default -> {
                    String dataType = typeByKey.getOrDefault(systemKey, "STRING");
                    dynamicData.put(systemKey, convertValue(rawValue, dataType));
                }
            }
        }

        if (idEmz == null || idEmz.isBlank()) return;

        try {
            medicalCaseRepo.upsert(
                    idEmz, reportYear, reportMonth, packageCode, serviceCode,
                    treatmentDuration,
                    interventionsCodes != null ? toPgArray(interventionsCodes) : "{}",
                    mainDiagnosis, statInclusion, reportInclusion, doctorName,
                    startDate != null ? startDate.toString() : null,
                    endDate != null ? endDate.toString() : null,
                    reportPayableAmount,
                    esoDate != null ? esoDate.toString() : null,
                    objectMapper.writeValueAsString(dynamicData)
            );
        } catch (JsonProcessingException e) {
            log.error("Failed to serialize dynamic_data for id_emz={}", idEmz, e);
        }
    }

    // --- Private: Adjustment row (Перерахунок) ---

    private void processAdjustmentRow(Map<String, String> row, Map<String, String> reverseMap, Map<String, String> typeByKey) {
        Map<String, Object> dynamicData = new HashMap<>();
        String idEmzRef = null;
        Integer reportYear = null;
        Integer reportMonth = null;
        BigDecimal amount = null;
        String packageCode = null;
        String serviceCode = null;
        String reason = null;

        for (Map.Entry<String, String> entry : row.entrySet()) {
            String systemKey = reverseMap.get(entry.getKey());
            String rawValue = entry.getValue();
            if (systemKey == null || systemKey.equals("IGNORE") || rawValue.isBlank()) continue;

            switch (systemKey) {
                case "id_emz_ref" -> idEmzRef = rawValue;
                case "report_year" -> reportYear = parseIntSafe(rawValue);
                case "report_month" -> reportMonth = parseIntSafe(rawValue);
                case "amount" -> amount = parseDecimalSafe(rawValue);
                case "package_code" -> packageCode = splittingService.firstToken(rawValue);
                case "service_code" -> serviceCode = splittingService.firstToken(rawValue);
                case "reason" -> reason = rawValue;
                default -> {
                    String dataType = typeByKey.getOrDefault(systemKey, "STRING");
                    dynamicData.put(systemKey, convertValue(rawValue, dataType));
                }
            }
        }

        if (amount == null) return;

        MedicalCase medicalCase = null;
        if (idEmzRef != null && !idEmzRef.isBlank()) {
            medicalCase = medicalCaseRepo.findByIdEmz(idEmzRef).orElse(null);
            if (medicalCase == null) {
                log.warn("Перерахунок: медичний випадок id_emz={} не знайдено", idEmzRef);
            }
        }

        CaseAdjustment adjustment = new CaseAdjustment();
        adjustment.setMedicalCase(medicalCase);
        adjustment.setReportYear(reportYear);
        adjustment.setReportMonth(reportMonth);
        adjustment.setAmount(amount);
        adjustment.setPackageCode(packageCode);
        adjustment.setServiceCode(serviceCode);
        adjustment.setReason(reason);
        adjustment.setDynamicData(dynamicData);
        adjustmentRepo.save(adjustment);
    }

    // --- Helpers ---

    private Object convertValue(String raw, String dataType) {
        return switch (dataType) {
            case "NUMBER" -> parseDecimalSafe(raw);
            case "BOOLEAN" -> parseBooleanSafe(raw);
            default -> raw;
        };
    }

    private Boolean parseBooleanSafe(String value) {
        if (value == null) return null;
        return switch (value.trim().toLowerCase()) {
            case "так", "yes", "true", "1", "правда" -> true;
            case "ні", "no", "false", "0", "неправда" -> false;
            default -> null;
        };
    }

    private void upsertMappingRules(TableTypeSettings tableType, Map<String, String> mappings) {
        for (Map.Entry<String, String> entry : mappings.entrySet()) {
            Optional<MappingRule> existing = mappingRuleRepo
                    .findByTableTypeSettings_TableTypeIdAndRawExcelHeader(tableType.getTableTypeId(), entry.getKey());
            MappingRule rule = existing.orElse(new MappingRule());
            rule.setTableTypeSettings(tableType);
            rule.setRawExcelHeader(entry.getKey());
            rule.setSystemKey(entry.getValue());
            mappingRuleRepo.save(rule);
        }
    }

    private Map<String, String> buildReverseMap(Map<String, String> mappings) {
        return new HashMap<>(mappings);
    }

    private int detectHeaderRow(List<List<String>> rows) {
        for (int i = 0; i < rows.size(); i++) {
            long nonEmpty = rows.get(i).stream().filter(c -> c != null && !c.isBlank()).count();
            if (nonEmpty >= 3) return i;
        }
        return 0;
    }

    private String generateSystemKey() {
        return "var_%03d".formatted(dictionaryRepo.count() + 1);
    }

    private Integer parseIntSafe(String value) {
        try { return (int) Double.parseDouble(value.replace(",", ".")); }
        catch (NumberFormatException e) { return null; }
    }

    private BigDecimal parseDecimalSafe(String value) {
        try { return new BigDecimal(value.replace(",", ".").replace(" ", "")); }
        catch (NumberFormatException e) { return null; }
    }

    private LocalDateTime parseDateSafe(String value) {
        if (value == null || value.isBlank()) return null;
        try { return LocalDateTime.parse(value, DateTimeFormatter.ISO_LOCAL_DATE_TIME); }
        catch (Exception e1) {
            try { return LocalDateTime.parse(value + "T00:00:00", DateTimeFormatter.ISO_LOCAL_DATE_TIME); }
            catch (Exception e2) { return null; }
        }
    }

    private LocalDateTime parseEsoDate(String value) {
        if (value == null || value.isBlank()) return null;
        String trimmed = value.trim();
        for (DateTimeFormatter fmt : ESO_DATE_FORMATTERS) {
            try {
                try {
                    return LocalDateTime.parse(trimmed, fmt);
                } catch (DateTimeParseException e) {
                    return LocalDate.parse(trimmed, fmt).atStartOfDay();
                }
            } catch (DateTimeParseException ignored) {
                // спробуємо наступний формат
            }
        }
        return null;
    }

    private String toPgArray(String[] codes) {
        StringBuilder sb = new StringBuilder("{");
        for (int i = 0; i < codes.length; i++) {
            if (i > 0) sb.append(",");
            sb.append("\"").append(codes[i].replace("\"", "\\\"")).append("\"");
        }
        return sb.append("}").toString();
    }
}
