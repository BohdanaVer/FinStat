package com.finstat.backend.import_excel;

import com.finstat.backend.import_excel.dto.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.*;
import java.util.stream.Collectors;

@Slf4j
@Service
@Transactional
@RequiredArgsConstructor
class ImportServiceImpl implements ImportService {

    private static final int PREVIEW_ROW_COUNT = 30;

    private static final List<DateTimeFormatter> DATE_FORMATTERS = List.of(
        DateTimeFormatter.ofPattern("dd.MM.yyyy HH:mm:ss"),
        DateTimeFormatter.ofPattern("dd.MM.yyyy H:mm:ss"),
        DateTimeFormatter.ofPattern("d.M.yyyy HH:mm:ss"),
        DateTimeFormatter.ofPattern("d.M.yyyy H:mm:ss"),
        DateTimeFormatter.ofPattern("dd.MM.yyyy HH:mm"),
        DateTimeFormatter.ofPattern("dd.MM.yyyy H:mm"),
        DateTimeFormatter.ofPattern("d.M.yyyy HH:mm"),
        DateTimeFormatter.ofPattern("d.M.yyyy H:mm"),
        DateTimeFormatter.ofPattern("dd.MM.yyyy"),
        DateTimeFormatter.ofPattern("d.M.yyyy"),
        DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss"),
        DateTimeFormatter.ofPattern("yyyy-MM-dd H:mm:ss"),
        DateTimeFormatter.ISO_LOCAL_DATE_TIME,
        DateTimeFormatter.ofPattern("yyyy-MM-dd")
    );

    private final ExcelParserService excelParser;
    private final MappingTriageService triageService;
    private final DoctorMappingService doctorMappingService;
    private final SplittingService splittingService;
    private final DiagnosisParserService diagnosisParser;
    private final DictionaryVariableRepository dictionaryRepo;
    private final TableTypeSettingsRepository tableTypeRepo;
    private final MappingRuleRepository mappingRuleRepo;
    private final DoctorMappingRuleRepository doctorMappingRuleRepo;
    private final MedicalCaseRepository medicalCaseRepo;
    private final CaseAdjustmentRepository adjustmentRepo;
    private final com.finstat.backend.hr.HrService hrService;

    // ─── Public API ──────────────────────────────────────────────────────────

    @Override
    @Transactional(readOnly = true)
    public PreviewResponse preview(MultipartFile file) {
        List<List<String>> rows = excelParser.getPreviewRows(file, PREVIEW_ROW_COUNT);
        return new PreviewResponse(rows, detectHeaderRow(rows));
    }

    @Override
    @Transactional(readOnly = true)
    public TriageResponse triage(MultipartFile file, Integer tableTypeId, int headerRowIndex) {
        return triageService.triage(tableTypeId, excelParser.extractHeaders(file, headerRowIndex));
    }

    @Override
    public void saveMapping(MultipartFile file, SaveMappingRequest request) {
        TableTypeSettings tableType = tableTypeRepo.findById(request.tableTypeId())
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST,
                "Невідомий тип звіту: " + request.tableTypeId()));

        upsertMappingRules(tableType, request.mappings());
        upsertDoctorMappingRules(request.doctorMappings());

        Map<String, String> typeByKey = new HashMap<>();
        dictionaryRepo.findAll().forEach(v -> typeByKey.put(v.getSystemKey(), v.getDataType()));

        List<Map<String, String>> rows = excelParser.parseFromRow(file, request.headerRowIndex());

        if (TableTypeInitializer.CODE_PERERAKHUNOK.equals(tableType.getCode())) {
            processAdjustments(rows, request.mappings(), typeByKey);
        } else {
            processMedicalCases(rows, request.mappings(), typeByKey, resolveDoctorMap(request.doctorMappings()));
        }
    }

    /** rawНазва (нормалізована) → id лікаря: усі збережені правила + перевизначення з запиту. */
    private Map<String, UUID> resolveDoctorMap(Map<String, UUID> requestMappings) {
        Map<String, UUID> resolved = new HashMap<>();
        doctorMappingRuleRepo.findAll().forEach(r -> resolved.put(normDoctor(r.getRawName()), r.getDoctorId()));
        if (requestMappings != null) {
            requestMappings.forEach((raw, id) -> { if (id != null) resolved.put(normDoctor(raw), id); });
        }
        return resolved;
    }

    private void upsertDoctorMappingRules(Map<String, UUID> doctorMappings) {
        if (doctorMappings == null || doctorMappings.isEmpty()) return;
        for (Map.Entry<String, UUID> e : doctorMappings.entrySet()) {
            if (e.getKey() == null || e.getKey().isBlank() || e.getValue() == null) continue;
            String raw = e.getKey().trim();
            DoctorMappingRule rule = doctorMappingRuleRepo.findByRawName(raw).orElseGet(DoctorMappingRule::new);
            rule.setRawName(raw);
            rule.setDoctorId(e.getValue());
            doctorMappingRuleRepo.save(rule);
        }
    }

    private static String normDoctor(String raw) {
        return raw == null ? null : raw.trim().toLowerCase();
    }

    @Override
    @Transactional(readOnly = true)
    public List<TableTypeDto> getTableTypes() {
        return tableTypeRepo.findAll().stream()
            .map(t -> new TableTypeDto(t.getTableTypeId(), t.getName(), t.getCode()))
            .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<DictionaryVariableDto> getDictionary(String tableType) {
        List<DictionaryVariable> vars = (tableType != null && !tableType.isBlank())
            ? dictionaryRepo.findByTableTypeIsNullOrTableTypeEquals(tableType)
            : dictionaryRepo.findAll();
        return vars.stream().map(this::toDto).toList();
    }

    @Override
    public DictionaryVariableDto createDictionaryVariable(CreateDictionaryVariableRequest request) {
        DictionaryVariable var = new DictionaryVariable();
        var.setSystemKey(generateSystemKey());
        var.setShortName(request.shortName());
        var.setDataType(request.dataType());
        var.setTableType(request.tableType());
        return toDto(dictionaryRepo.save(var));
    }

    @Override
    @Transactional(readOnly = true)
    public List<MappingRuleDto> getMappingRules(Integer tableTypeId) {
        Map<String, String> nameByKey = new HashMap<>();
        dictionaryRepo.findAll().forEach(v -> nameByKey.put(v.getSystemKey(), v.getShortName()));
        return mappingRuleRepo.findAllByTableTypeSettings_TableTypeId(tableTypeId).stream()
            .map(r -> new MappingRuleDto(r.getId(), r.getRawExcelHeader(), r.getSystemKey(),
                nameByKey.getOrDefault(r.getSystemKey(), r.getSystemKey())))
            .toList();
    }

    @Override
    public void deleteMappingRule(UUID id) {
        mappingRuleRepo.deleteById(id);
    }

    // ─── Мапінг лікарів ────────────────────────────────────────────────────────

    @Override
    @Transactional(readOnly = true)
    public DoctorTriageResponse doctorTriage(MultipartFile file, DoctorTriageRequest request) {
        String doctorHeader = request.columnMappings() == null ? null
            : request.columnMappings().entrySet().stream()
                .filter(e -> "doctor_name".equals(e.getValue()))
                .map(Map.Entry::getKey)
                .findFirst().orElse(null);
        if (doctorHeader == null) {
            return new DoctorTriageResponse(List.of(), List.of(), List.of());
        }
        List<Map<String, String>> rows = excelParser.parseFromRow(file, request.headerRowIndex());
        LinkedHashSet<String> distinct = new LinkedHashSet<>();
        for (Map<String, String> row : rows) {
            String v = row.get(doctorHeader);
            if (v != null && !v.isBlank()) distinct.add(v.trim());
        }
        return doctorMappingService.triage(new ArrayList<>(distinct));
    }

    @Override
    @Transactional(readOnly = true)
    public com.finstat.backend.hr.dto.DoctorDirectoryDto getDoctorsDirectory() {
        return hrService.getDoctorDirectory();
    }

    @Override
    public com.finstat.backend.hr.dto.DoctorRefDto createMappedDoctor(CreateMappedDoctorRequest request) {
        return hrService.createDoctorInDepartment(request.fullName(), request.departmentId());
    }

    @Override
    @Transactional(readOnly = true)
    public List<MedicalCaseDto> getMedicalCases(MedicalCaseFilter filter) {
        Specification<MedicalCase> spec = filter.noDate()
                ? MedicalCaseSpecs.noDate()
                : MedicalCaseSpecs.byPeriodRange(filter.yearFrom(), filter.monthFrom(), filter.yearTo(), filter.monthTo());
        Sort sort = Sort.by(Sort.Direction.DESC, "reportYear").and(Sort.by(Sort.Direction.DESC, "reportMonth"));
        List<MedicalCase> result = medicalCaseRepo.findAll(spec, sort);

        List<UUID> caseIds = result.stream().map(MedicalCase::getId).toList();
        Map<UUID, List<BigDecimal>> adjsByCase = adjustmentRepo.findByMedicalCaseIdIn(caseIds).stream()
            .filter(a -> a.getMedicalCaseId() != null)
            .collect(Collectors.groupingBy(
                CaseAdjustment::getMedicalCaseId,
                Collectors.mapping(CaseAdjustment::getAmount, Collectors.toList())
            ));

        Map<UUID, String> doctorNames = resolveDoctorNames(result);
        return result.stream()
            .map(c -> toDto(c, adjsByCase.getOrDefault(c.getId(), List.of()), doctorNames))
            .toList();
    }

    /** ПІБ змапованих лікарів (id → ПІБ) через HR-модуль — щоб показувати ім'я, не id. */
    private Map<UUID, String> resolveDoctorNames(List<MedicalCase> cases) {
        Set<UUID> ids = cases.stream()
            .map(MedicalCase::getDoctorId)
            .filter(Objects::nonNull)
            .collect(Collectors.toSet());
        return hrService.getDoctorNamesByIds(ids);
    }

    @Override
    @Transactional(readOnly = true)
    public List<CaseAdjustmentDto> getAdjustments(int yearFrom, int monthFrom, int yearTo, int monthTo) {
        return adjustmentRepo.findByReportPeriodBetween(yearFrom * 100 + monthFrom, yearTo * 100 + monthTo).stream()
            .map(a -> {
                String idEmz = a.getIdEmzRef() != null ? a.getIdEmzRef()
                    : (a.getMedicalCase() != null ? a.getMedicalCase().getIdEmz() : null);
                return new CaseAdjustmentDto(
                    a.getId(), a.getMedicalCaseId(), idEmz,
                    a.getReportYear(), a.getReportMonth(),
                    a.getAmount(), a.getPackageCode(), a.getServiceCode(), a.getReason(),
                    a.getDynamicData()
                );
            })
            .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public ImportStatsDto getCasesStats() {
        long withDate = medicalCaseRepo.countByReportYearIsNotNullAndReportMonthIsNotNull();
        long noDate = medicalCaseRepo.count() - withDate;
        return buildStats(medicalCaseRepo.findDistinctYearMonths(), withDate, noDate);
    }

    @Override
    @Transactional(readOnly = true)
    public ImportStatsDto getAdjustmentsStats() {
        long withDate = adjustmentRepo.countByReportYearIsNotNullAndReportMonthIsNotNull();
        long noDate = adjustmentRepo.count() - withDate;
        return buildStats(adjustmentRepo.findDistinctYearMonths(), withDate, noDate);
    }

    @Override
    @Transactional(readOnly = true)
    public ZvitStatsDto getZvitStats() {
        long totalWithDate = medicalCaseRepo.countByReportYearIsNotNullAndReportMonthIsNotNull();
        long covered = medicalCaseRepo.countByReportPayableAmountIsNotNull();
        List<Integer> allMonths = medicalCaseRepo.findDistinctYearMonths();
        List<Integer> coveredMonths = medicalCaseRepo.findDistinctYearMonthsWithPayableAmount();
        String first = coveredMonths.isEmpty() ? null : toYearMonth(coveredMonths.get(0));
        String last  = coveredMonths.isEmpty() ? null : toYearMonth(coveredMonths.get(coveredMonths.size() - 1));
        Set<Integer> coveredSet = new HashSet<>(coveredMonths);
        List<String> uncovered = allMonths.stream()
                .filter(m -> !coveredSet.contains(m))
                .map(ImportServiceImpl::toYearMonth)
                .toList();
        return new ZvitStatsDto(covered, totalWithDate, first, last, uncovered);
    }

    private ImportStatsDto buildStats(List<Integer> presentYearMonths, long withDateCount, long noDateCount) {
        if (presentYearMonths.isEmpty()) {
            return new ImportStatsDto(withDateCount, noDateCount, null, null, List.of());
        }
        String first = toYearMonth(presentYearMonths.get(0));
        String last  = toYearMonth(presentYearMonths.get(presentYearMonths.size() - 1));
        Set<Integer> present = new HashSet<>(presentYearMonths);
        List<String> missing = new ArrayList<>();
        int cur = presentYearMonths.get(0);
        int end = presentYearMonths.get(presentYearMonths.size() - 1);
        while (cur < end) {
            cur = nextYearMonth(cur);
            if (!present.contains(cur) && cur < end) missing.add(toYearMonth(cur));
        }
        return new ImportStatsDto(withDateCount, noDateCount, first, last, missing);
    }

    private static String toYearMonth(int ym) {
        return String.format("%04d-%02d", ym / 100, ym % 100);
    }

    private static int nextYearMonth(int ym) {
        int year = ym / 100, month = ym % 100;
        return month == 12 ? (year + 1) * 100 + 1 : year * 100 + (month + 1);
    }

    @Override
    @Transactional
    public void deleteCasesWithNoDate() {
        List<MedicalCase> cases = medicalCaseRepo.findAll(Specification.where(MedicalCaseSpecs.noDate()));
        if (cases.isEmpty()) return;
        List<UUID> ids = cases.stream().map(MedicalCase::getId).toList();
        List<CaseAdjustment> linked = adjustmentRepo.findByMedicalCaseIdIn(ids);
        linked.forEach(a -> a.setMedicalCase(null));
        if (!linked.isEmpty()) adjustmentRepo.saveAll(linked);
        medicalCaseRepo.deleteAll(cases);
    }

    @Override
    @Transactional
    public void deleteCasesForMonth(int year, int month) {
        List<MedicalCase> cases = medicalCaseRepo.findByReportYearAndReportMonth(year, month);
        if (cases.isEmpty()) return;
        // Null out adjustment references before deletion to avoid FK violation
        List<UUID> ids = cases.stream().map(MedicalCase::getId).toList();
        List<CaseAdjustment> linked = adjustmentRepo.findByMedicalCaseIdIn(ids);
        linked.forEach(a -> a.setMedicalCase(null));
        adjustmentRepo.saveAll(linked);
        medicalCaseRepo.deleteAll(cases);
    }

    @Override
    @Transactional
    public void deleteAdjustmentsForMonth(int year, int month) {
        adjustmentRepo.deleteByReportYearAndReportMonth(year, month);
    }

    @Override
    @Transactional
    public void deleteCaseById(UUID id) {
        List<CaseAdjustment> linked = adjustmentRepo.findByMedicalCaseIdIn(List.of(id));
        linked.forEach(a -> a.setMedicalCase(null));
        if (!linked.isEmpty()) adjustmentRepo.saveAll(linked);
        medicalCaseRepo.deleteById(id);
    }

    @Override
    @Transactional
    public MedicalCaseDto updateCase(UUID id, UpdateMedicalCaseRequest req) {
        MedicalCase mc = medicalCaseRepo.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Випадок не знайдено"));
        if (req.idEmz() != null && !req.idEmz().isBlank()) mc.setIdEmz(req.idEmz());
        mc.setReportYear(req.reportYear());
        mc.setReportMonth(req.reportMonth());
        mc.setPackageCode(req.packageCode());
        mc.setServiceCode(req.serviceCode());
        mc.setTreatmentDuration(req.treatmentDuration());
        mc.setMainDiagnosis(req.mainDiagnosis());
        mc.setDoctorName(req.doctorName());
        mc.setStartDate(req.startDate() != null ? parseDateTime(req.startDate()) : null);
        mc.setEndDate(req.endDate() != null ? parseDateTime(req.endDate()) : null);
        mc.setEsoDate(req.esoDate() != null ? parseDateTime(req.esoDate()) : null);
        mc.setStatInclusion(req.statInclusion());
        mc.setReportInclusion(req.reportInclusion());
        mc.setReportPayableAmount(req.reportPayableAmount());
        MedicalCase saved = medicalCaseRepo.save(mc);
        List<BigDecimal> adjustments = adjustmentRepo.findByMedicalCaseIdIn(List.of(id))
                .stream().map(CaseAdjustment::getAmount).toList();
        Map<UUID, String> doctorNames = saved.getDoctorId() != null
                ? hrService.getDoctorNamesByIds(List.of(saved.getDoctorId()))
                : Map.of();
        return toDto(saved, adjustments, doctorNames);
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<MedicalCase> getCaseById(UUID id) {
        return medicalCaseRepo.findById(id);
    }

    @Override
    @Transactional(readOnly = true)
    public List<MedicalCase> getCasesForPeriod(int year, int month) {
        return medicalCaseRepo.findAll(
            Specification.where(MedicalCaseSpecs.byYear(year)).and(MedicalCaseSpecs.byMonth(month))
        );
    }

    // ─── Import processing ───────────────────────────────────────────────────

    private void processMedicalCases(List<Map<String, String>> rows, Map<String, String> mappings,
                                      Map<String, String> typeByKey, Map<String, UUID> doctorByRaw) {
        Set<String> allIdEmz = new LinkedHashSet<>();
        for (Map<String, String> row : rows) {
            for (Map.Entry<String, String> e : row.entrySet()) {
                if ("id_emz".equals(mappings.get(e.getKey())) && !e.getValue().isBlank()) {
                    allIdEmz.add(e.getValue().trim());
                }
            }
        }
        Map<String, MedicalCase> existingByEmz = medicalCaseRepo.findAllByIdEmzIn(allIdEmz)
            .stream().collect(Collectors.toMap(MedicalCase::getIdEmz, mc -> mc));

        List<MedicalCase> toSave = rows.stream()
            .map(row -> buildMedicalCase(row, mappings, typeByKey, existingByEmz, doctorByRaw))
            .filter(Objects::nonNull)
            .toList();
        List<MedicalCase> saved = medicalCaseRepo.saveAll(toSave);

        // Link any orphaned adjustments that were imported before their cases
        List<String> savedRefs = saved.stream().map(MedicalCase::getIdEmz).toList();
        if (!savedRefs.isEmpty()) {
            Map<String, MedicalCase> savedByEmz = saved.stream()
                .collect(Collectors.toMap(MedicalCase::getIdEmz, mc -> mc));
            List<CaseAdjustment> orphaned = adjustmentRepo.findByMedicalCaseIdIsNullAndIdEmzRefIn(savedRefs);
            orphaned.forEach(a -> a.setMedicalCase(savedByEmz.get(a.getIdEmzRef())));
            if (!orphaned.isEmpty()) adjustmentRepo.saveAll(orphaned);
        }
    }

    private void processAdjustments(List<Map<String, String>> rows, Map<String, String> mappings,
                                     Map<String, String> typeByKey) {
        Set<String> allRefs = new LinkedHashSet<>();
        for (Map<String, String> row : rows) {
            for (Map.Entry<String, String> e : row.entrySet()) {
                if ("id_emz_ref".equals(mappings.get(e.getKey())) && !e.getValue().isBlank()) {
                    allRefs.add(e.getValue().trim());
                }
            }
        }
        Map<String, MedicalCase> caseByRef = medicalCaseRepo.findAllByIdEmzIn(allRefs)
            .stream().collect(Collectors.toMap(MedicalCase::getIdEmz, mc -> mc));

        List<CaseAdjustment> toSave = rows.stream()
            .map(row -> buildAdjustment(row, mappings, typeByKey, caseByRef))
            .filter(Objects::nonNull)
            .toList();
        adjustmentRepo.saveAll(toSave);
    }

    private MedicalCase buildMedicalCase(Map<String, String> row, Map<String, String> mappings,
                                          Map<String, String> typeByKey,
                                          Map<String, MedicalCase> existingByEmz,
                                          Map<String, UUID> doctorByRaw) {
        Map<String, Object> dynamic = new HashMap<>();
        String idEmz = null;
        Integer year = null, month = null, duration = null;
        String pkg = null, svc = null, diagnosis = null, doctor = null;
        String[] interventions = null;
        Boolean statInclusion = null, reportInclusion = null;
        LocalDateTime start = null, end = null, esoDate = null;
        BigDecimal payable = null;

        for (Map.Entry<String, String> e : row.entrySet()) {
            String key = mappings.get(e.getKey());
            String val = e.getValue();
            if (key == null || "IGNORE".equals(key) || val.isBlank()) continue;
            switch (key) {
                case "id_emz"                -> idEmz = val;
                case "report_year"           -> year = parseInt(val);
                case "report_month"          -> month = parseInt(val);
                case "treatment_duration"    -> duration = parseInt(val);
                case "package_code"          -> { pkg = splittingService.firstToken(val); dynamic.put("package_raw", val.trim()); }
                case "service_code"          -> { svc = splittingService.firstToken(val); dynamic.put("service_raw", val.trim()); }
                case "interventions_codes"   -> { var s = splittingService.splitCodesFromRaw(val); interventions = s.codes(); dynamic.put("interventions_raw", s.rawText()); }
                case "main_diagnosis"        -> { var d = diagnosisParser.parse(val); diagnosis = d.cleanCode(); dynamic.put("main_diagnosis_raw", d.rawText()); }
                case "stat_inclusion"        -> statInclusion = parseBool(val);
                case "report_inclusion"      -> reportInclusion = parseBool(val);
                case "doctor_name"           -> doctor = val;
                case "start_date"            -> start = parseDateTime(val);
                case "end_date"              -> end = parseDateTime(val);
                case "report_payable_amount" -> payable = parseDecimal(val);
                case "eso_date"              -> esoDate = parseDateTime(val);
                default                      -> dynamic.put(key, convertValue(val, typeByKey.getOrDefault(key, "STRING")));
            }
        }

        if (idEmz == null || idEmz.isBlank()) return null;

        MedicalCase mc = existingByEmz.getOrDefault(idEmz, new MedicalCase());
        mc.setIdEmz(idEmz);
        if (year != null)        mc.setReportYear(year);
        if (month != null)       mc.setReportMonth(month);
        if (duration != null)    mc.setTreatmentDuration(duration);
        if (pkg != null)         mc.setPackageCode(pkg);
        if (svc != null)         mc.setServiceCode(svc);
        if (interventions != null) mc.setInterventionsCodes(interventions);
        if (diagnosis != null)   mc.setMainDiagnosis(diagnosis);
        if (statInclusion != null)   mc.setStatInclusion(statInclusion);
        if (reportInclusion != null) mc.setReportInclusion(reportInclusion);
        if (doctor != null) {
            mc.setDoctorName(doctor);
            UUID docId = doctorByRaw.get(normDoctor(doctor));
            if (docId != null) mc.setDoctorId(docId);
        }
        if (start != null)       mc.setStartDate(start);
        if (end != null)         mc.setEndDate(end);
        if (payable != null)     mc.setReportPayableAmount(payable);
        if (esoDate != null)     mc.setEsoDate(esoDate);

        Map<String, Object> merged = new HashMap<>(mc.getDynamicData() != null ? mc.getDynamicData() : Map.of());
        merged.putAll(dynamic);
        mc.setDynamicData(merged);
        return mc;
    }

    private CaseAdjustment buildAdjustment(Map<String, String> row, Map<String, String> mappings,
                                            Map<String, String> typeByKey,
                                            Map<String, MedicalCase> caseByRef) {
        Map<String, Object> dynamic = new HashMap<>();
        String ref = null;
        Integer year = null, month = null;
        BigDecimal amount = null;
        String pkg = null, svc = null, reason = null;

        for (Map.Entry<String, String> e : row.entrySet()) {
            String key = mappings.get(e.getKey());
            String val = e.getValue();
            if (key == null || "IGNORE".equals(key) || val.isBlank()) continue;
            switch (key) {
                case "id_emz_ref"   -> ref = val;
                case "report_year"  -> year = parseInt(val);
                case "report_month" -> month = parseInt(val);
                case "amount"       -> amount = parseDecimal(val);
                case "package_code" -> pkg = splittingService.firstToken(val);
                case "service_code" -> svc = splittingService.firstToken(val);
                case "reason"       -> reason = val;
                default             -> dynamic.put(key, convertValue(val, typeByKey.getOrDefault(key, "STRING")));
            }
        }

        if (amount == null) return null;
        if (ref != null && !caseByRef.containsKey(ref)) {
            log.warn("Перерахунок: медичний випадок id_emz={} не знайдено", ref);
        }

        CaseAdjustment a = new CaseAdjustment();
        a.setIdEmzRef(ref);
        a.setMedicalCase(ref != null ? caseByRef.get(ref) : null);
        a.setReportYear(year);
        a.setReportMonth(month);
        a.setAmount(amount);
        a.setPackageCode(pkg);
        a.setServiceCode(svc);
        a.setReason(reason);
        a.setDynamicData(dynamic);
        return a;
    }

    // ─── Helpers ─────────────────────────────────────────────────────────────

    private void upsertMappingRules(TableTypeSettings tableType, Map<String, String> mappings) {
        Map<String, MappingRule> existing = mappingRuleRepo
            .findAllByTableTypeSettings_TableTypeId(tableType.getTableTypeId()).stream()
            .collect(Collectors.toMap(MappingRule::getRawExcelHeader, r -> r));

        List<MappingRule> toSave = mappings.entrySet().stream()
            .map(e -> {
                MappingRule rule = existing.getOrDefault(e.getKey(), new MappingRule());
                rule.setTableTypeSettings(tableType);
                rule.setRawExcelHeader(e.getKey());
                rule.setSystemKey(e.getValue());
                return rule;
            })
            .toList();
        mappingRuleRepo.saveAll(toSave);
    }

    private Object convertValue(String val, String dataType) {
        return switch (dataType) {
            case "NUMBER"  -> parseDecimal(val);
            case "BOOLEAN" -> parseBool(val);
            case "DATE"    -> parseDateTime(val);
            default        -> val;
        };
    }

    private LocalDateTime parseDateTime(String val) {
        if (val == null || val.isBlank()) return null;
        String s = val.trim();
        for (DateTimeFormatter f : DATE_FORMATTERS) {
            try { return LocalDateTime.parse(s, f); } catch (DateTimeParseException ignored) {}
            try { return LocalDate.parse(s, f).atStartOfDay(); } catch (DateTimeParseException ignored) {}
        }
        log.warn("Could not parse date: '{}'", s);
        return null;
    }

    private Boolean parseBool(String val) {
        if (val == null) return null;
        return switch (val.trim().toLowerCase()) {
            case "так", "yes", "true", "1", "правда" -> true;
            case "ні", "no", "false", "0", "неправда" -> false;
            default -> null;
        };
    }

    private Integer parseInt(String val) {
        try { return (int) Double.parseDouble(val.replace(",", ".")); }
        catch (NumberFormatException ignored) { return null; }
    }

    private BigDecimal parseDecimal(String val) {
        try { return new BigDecimal(val.replace(",", ".").replace(" ", "")); }
        catch (NumberFormatException ignored) { return null; }
    }

    private int detectHeaderRow(List<List<String>> rows) {
        for (int i = 0; i < rows.size(); i++) {
            if (rows.get(i).stream().filter(c -> c != null && !c.isBlank()).count() >= 3) return i;
        }
        return 0;
    }

    private String generateSystemKey() {
        int max = dictionaryRepo.findAll().stream()
            .map(DictionaryVariable::getSystemKey)
            .filter(k -> k != null && k.matches("var_\\d+"))
            .mapToInt(k -> Integer.parseInt(k.substring(4)))
            .max().orElse(0);
        return "var_%03d".formatted(max + 1);
    }

    private DictionaryVariableDto toDto(DictionaryVariable v) {
        return new DictionaryVariableDto(v.getId(), v.getSystemKey(), v.getShortName(), v.getDataType(), v.getTableType());
    }

    private MedicalCaseDto toDto(MedicalCase c, List<BigDecimal> adjustments, Map<UUID, String> doctorNames) {
        String display = c.getDoctorId() != null
            ? doctorNames.getOrDefault(c.getDoctorId(), c.getDoctorName())
            : c.getDoctorName();
        return new MedicalCaseDto(
            c.getId(), c.getIdEmz(), c.getReportYear(), c.getReportMonth(),
            c.getPackageCode(), c.getServiceCode(), c.getTreatmentDuration(),
            c.getInterventionsCodes(), c.getMainDiagnosis(),
            c.getStatInclusion(), c.getReportInclusion(),
            c.getDoctorName(), c.getDoctorId(), display, c.getStartDate(), c.getEndDate(),
            c.getReportPayableAmount(), c.getEsoDate(), adjustments, c.getDynamicData()
        );
    }
}
