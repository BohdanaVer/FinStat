package com.finstat.backend.report_constructor;

import com.finstat.backend.hr.HrService;
import com.finstat.backend.hr.dto.DoctorPlacementDto;
import com.finstat.backend.import_excel.ImportService;
import com.finstat.backend.import_excel.MedicalCase;
import com.finstat.backend.report_constructor.dto.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.expression.EvaluationContext;
import org.springframework.expression.Expression;
import org.springframework.expression.ExpressionParser;
import org.springframework.expression.spel.standard.SpelExpressionParser;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Aggregated (pivot) report engine: groups the already-computed rows of a per-case
 * {@link ReportTemplate} (calculated_report_rows) by a user-configurable, reorderable set of
 * fields, and produces one output row per unique group with FIELD/ATTRIBUTE/AGGREGATE/DERIVED/
 * CONST columns. See feature_05 §"ПРОБЛЕМА 1".
 */
@Slf4j
@Service
@Transactional
@RequiredArgsConstructor
class AggregateReportServiceImpl implements AggregateReportService {

    private static final Set<String> AGG_FUNCS = Set.of("SUM", "MIN", "MAX", "COUNT", "AVG");

    /** Ключ групування «Лікар» (core-поле). Наявність його дає неявний рівень «Відділення». */
    private static final String DOCTOR_FIELD_KEY = "doctor_name";
    private static final String NO_DEPARTMENT = "Без відділення";

    private final AggregateReportRepository aggregateReportRepo;
    private final AggregateGroupKeyRepository groupKeyRepo;
    private final AggregateColumnRepository aggregateColumnRepo;
    private final AggregateReportRowRepository aggregateRowRepo;
    private final ReportTemplateRepository templateRepo;
    private final ReportColumnRepository columnRepo;
    private final CalculatedReportRowRepository calculatedRowRepo;
    private final FormulaEngine formulaEngine;
    private final FormulaCompiler formulaCompiler;
    private final FormulaValidator formulaValidator;
    private final ImportService importService;
    private final HrService hrService;
    private final ExpressionParser parser = new SpelExpressionParser();

    // ── Reports ──────────────────────────────────────────────────────────────

    @Override
    @Transactional(readOnly = true)
    public List<AggregateReportDto> getAll() {
        return aggregateReportRepo.findAll().stream().map(this::toAggregateReportDto).toList();
    }

    @Override
    public AggregateReportDto create(CreateAggregateReportRequest req) {
        if (req.name() == null || req.name().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Назва обов'язкова");
        }
        if (req.sourceTemplateId() == null || !templateRepo.existsById(req.sourceTemplateId())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Оберіть звіт-джерело");
        }
        AggregateReport report = new AggregateReport();
        report.setName(req.name());
        report.setSourceTemplateId(req.sourceTemplateId());
        return toAggregateReportDto(aggregateReportRepo.save(report));
    }

    @Override
    public AggregateReportDto update(UUID id, UpdateAggregateReportRequest req) {
        AggregateReport report = aggregateReportRepo.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Aggregate report not found: " + id));
        if (req.name() != null) {
            if (req.name().isBlank()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Назва обов'язкова");
            report.setName(req.name());
        }
        return toAggregateReportDto(aggregateReportRepo.save(report));
    }

    @Override
    public void delete(UUID id) {
        if (!aggregateReportRepo.existsById(id)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Aggregate report not found: " + id);
        }
        groupKeyRepo.deleteByAggregateReportId(id);
        aggregateColumnRepo.deleteByAggregateReportId(id);
        aggregateRowRepo.deleteByAggregateReportId(id);
        aggregateReportRepo.deleteById(id);
    }

    // ── Group keys ───────────────────────────────────────────────────────────

    @Override
    @Transactional(readOnly = true)
    public List<GroupKeyDto> getGroupKeys(UUID aggregateReportId) {
        return groupKeyRepo.findByAggregateReportIdOrderByKeyOrder(aggregateReportId).stream()
                .map(k -> new GroupKeyDto(k.getKeyOrder(), k.getFieldKey()))
                .toList();
    }

    @Override
    public List<GroupKeyDto> saveGroupKeys(UUID aggregateReportId, SaveGroupKeysRequest req) {
        if (!aggregateReportRepo.existsById(aggregateReportId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Aggregate report not found: " + aggregateReportId);
        }
        List<String> keys = req.fieldKeys() != null ? req.fieldKeys() : List.of();
        if (keys.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Додайте хоча б один ключ групування");
        }
        if (keys.stream().distinct().count() != keys.size()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Ключі групування не повинні повторюватись");
        }
        groupKeyRepo.deleteByAggregateReportId(aggregateReportId);
        List<AggregateGroupKey> saved = new ArrayList<>();
        for (int i = 0; i < keys.size(); i++) {
            AggregateGroupKey k = new AggregateGroupKey();
            k.setAggregateReportId(aggregateReportId);
            k.setKeyOrder(i);
            k.setFieldKey(keys.get(i));
            saved.add(k);
        }
        groupKeyRepo.saveAll(saved);
        return saved.stream().map(k -> new GroupKeyDto(k.getKeyOrder(), k.getFieldKey())).toList();
    }

    // ── Columns ──────────────────────────────────────────────────────────────

    @Override
    @Transactional(readOnly = true)
    public List<AggregateColumnDto> getColumns(UUID aggregateReportId) {
        return aggregateColumnRepo.findByAggregateReportIdOrderByColumnOrder(aggregateReportId).stream()
                .map(this::toAggregateColumnDto)
                .toList();
    }

    @Override
    public AggregateColumnDto addColumn(UUID aggregateReportId, CreateAggregateColumnRequest req) {
        AggregateReport report = aggregateReportRepo.findById(aggregateReportId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Aggregate report not found: " + aggregateReportId));
        if (req.displayName() == null || req.displayName().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Назва колонки обов'язкова");
        }
        int maxOrder = aggregateColumnRepo.findMaxColumnOrder(aggregateReportId);
        AggregateColumn col = new AggregateColumn();
        col.setAggregateReportId(aggregateReportId);
        col.setColumnOrder(maxOrder + 1);
        col.setDisplayName(req.displayName());
        applyKindConfig(col, report, req.kind(), req.fieldKey(), req.attrAst(), req.aggFunc(),
                req.sourceColumnId(), req.derivedAst(), req.constValue());
        return toAggregateColumnDto(aggregateColumnRepo.save(col));
    }

    @Override
    public AggregateColumnDto updateColumn(UUID aggregateReportId, UUID columnId, UpdateAggregateColumnRequest req) {
        AggregateReport report = aggregateReportRepo.findById(aggregateReportId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Aggregate report not found: " + aggregateReportId));
        AggregateColumn col = aggregateColumnRepo.findById(columnId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Column not found: " + columnId));
        if (!col.getAggregateReportId().equals(aggregateReportId)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Column does not belong to aggregate report");
        }
        if (req.displayName() != null) {
            if (req.displayName().isBlank()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Назва обов'язкова");
            col.setDisplayName(req.displayName());
        }
        if (req.kind() != null) {
            applyKindConfig(col, report, req.kind(), req.fieldKey(), req.attrAst(), req.aggFunc(),
                    req.sourceColumnId(), req.derivedAst(), req.constValue());
        }
        return toAggregateColumnDto(aggregateColumnRepo.save(col));
    }

    /** Populates the kind-specific fields of a column and clears the ones the other kinds use. */
    private void applyKindConfig(AggregateColumn col, AggregateReport report, String kind, String fieldKey,
                                 Map<String, Object> attrAst, String aggFunc, UUID sourceColumnId,
                                 Map<String, Object> derivedAst, String constValue) {
        if (kind == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Оберіть тип колонки");

        col.setKind(kind);
        col.setFieldKey(null);
        col.setAttrAst(null);
        col.setAttrExpression(null);
        col.setAggFunc(null);
        col.setSourceColumnId(null);
        col.setDerivedAst(null);
        col.setDerivedExpression(null);
        col.setConstValue(null);

        switch (kind) {
            case "FIELD" -> {
                if (fieldKey == null || fieldKey.isBlank()) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Оберіть поле");
                }
                col.setFieldKey(fieldKey);
            }
            case "ATTRIBUTE" -> {
                formulaValidator.validate(attrAst, null, false);
                col.setAttrAst(attrAst);
                col.setAttrExpression(formulaCompiler.compile(attrAst));
            }
            case "AGGREGATE" -> {
                if (aggFunc == null || !AGG_FUNCS.contains(aggFunc)) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Оберіть функцію підсумку");
                }
                if (!"COUNT".equals(aggFunc)) {
                    if (sourceColumnId == null) {
                        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Оберіть колонку джерела");
                    }
                    ReportColumn sourceCol = columnRepo.findById(sourceColumnId)
                            .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Колонку джерела не знайдено"));
                    if (!sourceCol.getTemplateId().equals(report.getSourceTemplateId())) {
                        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Колонка джерела не належить обраному звіту");
                    }
                }
                col.setAggFunc(aggFunc);
                col.setSourceColumnId(sourceColumnId);
            }
            case "DERIVED" -> {
                formulaValidator.validate(derivedAst, null, false);
                col.setDerivedAst(derivedAst);
                col.setDerivedExpression(formulaCompiler.compile(derivedAst));
            }
            case "CONST" -> col.setConstValue(constValue != null ? constValue : "");
            default -> throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Невідомий тип колонки: " + kind);
        }
    }

    @Override
    public void deleteColumn(UUID columnId) {
        if (!aggregateColumnRepo.existsById(columnId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Column not found: " + columnId);
        }
        aggregateColumnRepo.deleteById(columnId);
    }

    @Override
    public void reorderColumns(UUID aggregateReportId, ReorderAggregateColumnsRequest req) {
        List<AggregateColumn> columns = aggregateColumnRepo.findByAggregateReportIdOrderByColumnOrder(aggregateReportId);
        Map<UUID, AggregateColumn> byId = columns.stream().collect(Collectors.toMap(AggregateColumn::getId, c -> c));
        for (ReorderAggregateColumnsRequest.ColumnOrderItem item : req.items()) {
            AggregateColumn c = byId.get(item.columnId());
            if (c != null) c.setColumnOrder(item.newOrder());
        }
        aggregateColumnRepo.saveAll(columns);
    }

    // ── Calculation ──────────────────────────────────────────────────────────

    @Override
    public void calculate(UUID aggregateReportId, AggregateCalculateRequest req) {
        calculateOneMonth(aggregateReportId, req.year(), req.month(), true);
    }

    @Override
    public void calculateRange(UUID aggregateReportId, CalculateRangeRequest req) {
        // Months whose source report wasn't calculated are skipped rather than aborting the whole range.
        for (PeriodRangeUtils.YearMonth ym : PeriodRangeUtils.monthsInRange(
                req.yearFrom(), req.monthFrom(), req.yearTo(), req.monthTo())) {
            calculateOneMonth(aggregateReportId, ym.year(), ym.month(), false);
        }
    }

    private void calculateOneMonth(UUID aggregateReportId, int year, int month, boolean throwIfNoData) {
        String targetPeriod = String.format("%04d-%02d", year, month);

        AggregateReport report = aggregateReportRepo.findById(aggregateReportId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Aggregate report not found: " + aggregateReportId));

        List<AggregateGroupKey> groupKeys = groupKeyRepo.findByAggregateReportIdOrderByKeyOrder(aggregateReportId);
        if (groupKeys.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Додайте хоча б один ключ групування");
        }
        List<AggregateColumn> columns = aggregateColumnRepo.findByAggregateReportIdOrderByColumnOrder(aggregateReportId);

        List<CalculatedReportRow> sourceRows =
                calculatedRowRepo.findByTemplateIdAndReportYearAndReportMonth(report.getSourceTemplateId(), year, month);
        if (sourceRows.isEmpty()) {
            if (throwIfNoData) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Спершу обрахуйте основний звіт за " + targetPeriod);
            }
            return;
        }

        // Medical cases for the period, 1:1 with sourceRows via medicalCaseId (both derive from the same case set).
        Map<UUID, MedicalCase> casesById = importService.getCasesForPeriod(year, month).stream()
                .collect(Collectors.toMap(MedicalCase::getId, mc -> mc, (a, b) -> a));

        // Якщо лікар — ключ групування: групуємо за канонічним ПІБ з Кадрів (об'єднує варіанти запису)
        // і резолвимо відділення на цей місяць для неявного рівня «Відділення».
        boolean doctorIsKey = groupKeys.stream().anyMatch(k -> DOCTOR_FIELD_KEY.equals(k.getFieldKey()));
        final Map<UUID, String> doctorNames;
        final Map<UUID, DoctorPlacementDto> placements;
        if (doctorIsKey) {
            Set<UUID> doctorIds = casesById.values().stream()
                    .map(MedicalCase::getDoctorId).filter(Objects::nonNull).collect(Collectors.toSet());
            doctorNames = hrService.getDoctorNamesByIds(doctorIds);
            placements = hrService.getDoctorPlacements(doctorIds, targetPeriod);
        } else {
            doctorNames = Map.of();
            placements = Map.of();
        }

        // Group source rows by the tuple of group-key field values.
        Map<List<Object>, List<CalculatedReportRow>> grouped = new LinkedHashMap<>();
        Map<List<Object>, MedicalCase> representatives = new LinkedHashMap<>();
        for (CalculatedReportRow row : sourceRows) {
            MedicalCase mc = casesById.get(row.getMedicalCaseId());
            if (mc == null) continue; // case removed since the source report was calculated — skip defensively
            List<Object> tuple = groupKeys.stream()
                    .map(k -> groupValue(mc, k.getFieldKey(), doctorNames))
                    .toList();
            grouped.computeIfAbsent(tuple, t -> new ArrayList<>()).add(row);
            representatives.putIfAbsent(tuple, mc);
        }

        // Pre-parse ATTRIBUTE / DERIVED expressions; order DERIVED columns by their REF dependencies.
        Map<UUID, Expression> compiledAttr = new HashMap<>();
        Map<UUID, Expression> compiledDerived = new HashMap<>();
        Map<UUID, Set<UUID>> derivedDeps = new HashMap<>();
        for (AggregateColumn col : columns) {
            if ("ATTRIBUTE".equals(col.getKind()) && col.getAttrExpression() != null) {
                try {
                    compiledAttr.put(col.getId(), parser.parseExpression(col.getAttrExpression()));
                } catch (Exception e) {
                    log.warn("Failed to compile ATTRIBUTE column {}: {}", col.getId(), e.getMessage());
                }
            }
            if ("DERIVED".equals(col.getKind())) {
                if (col.getDerivedExpression() != null) {
                    try {
                        compiledDerived.put(col.getId(), parser.parseExpression(col.getDerivedExpression()));
                    } catch (Exception e) {
                        log.warn("Failed to compile DERIVED column {}: {}", col.getId(), e.getMessage());
                    }
                }
                Set<UUID> refs = new HashSet<>();
                if (col.getDerivedAst() != null) RefGraphUtils.collectRefs(col.getDerivedAst(), refs);
                derivedDeps.put(col.getId(), refs);
            }
        }
        List<AggregateColumn> nonDerived = columns.stream().filter(c -> !"DERIVED".equals(c.getKind())).toList();
        List<AggregateColumn> derivedColumns = columns.stream().filter(c -> "DERIVED".equals(c.getKind())).toList();
        List<AggregateColumn> orderedDerived = RefGraphUtils.topoSort(derivedColumns, AggregateColumn::getId, derivedDeps);

        aggregateRowRepo.deleteByAggregateReportIdAndReportYearAndReportMonth(aggregateReportId, year, month);

        List<AggregateReportRow> results = new ArrayList<>();
        for (Map.Entry<List<Object>, List<CalculatedReportRow>> e : grouped.entrySet()) {
            List<CalculatedReportRow> groupRows = e.getValue();
            MedicalCase representative = representatives.get(e.getKey());

            Map<String, Object> groupValues = new LinkedHashMap<>();
            for (int i = 0; i < groupKeys.size(); i++) {
                groupValues.put(groupKeys.get(i).getFieldKey(), e.getKey().get(i));
            }

            // ATTRIBUTE/DERIVED evaluate in the representative case's context (its package, dynamic data, #coeffFns).
            EvaluationContext ctx = representative != null
                    ? formulaEngine.buildContext(representative, representative.getPackageCode(), targetPeriod)
                    : null;

            Map<String, Object> columnValues = new LinkedHashMap<>();

            for (AggregateColumn col : nonDerived) {
                Object value = switch (col.getKind()) {
                    case "FIELD" -> firstNonNull(groupRows, casesById, col.getFieldKey());
                    case "ATTRIBUTE" -> {
                        if (ctx == null) yield null;
                        Expression expr = compiledAttr.get(col.getId());
                        yield expr != null ? formulaEngine.evaluate(expr, ctx) : null;
                    }
                    case "AGGREGATE" -> aggregate(groupRows, col.getAggFunc(), col.getSourceColumnId());
                    case "CONST" -> col.getConstValue();
                    default -> null;
                };
                columnValues.put(col.getId().toString(), value);
                if (ctx != null) ctx.setVariable(FormulaCompiler.refVar(col.getId().toString()), value);
            }

            for (AggregateColumn col : orderedDerived) {
                Object value = null;
                if (ctx != null) {
                    Expression expr = compiledDerived.get(col.getId());
                    value = expr != null ? formulaEngine.evaluate(expr, ctx) : null;
                }
                columnValues.put(col.getId().toString(), value);
                if (ctx != null) ctx.setVariable(FormulaCompiler.refVar(col.getId().toString()), value);
            }

            AggregateReportRow row = new AggregateReportRow();
            row.setAggregateReportId(aggregateReportId);
            row.setReportYear(year);
            row.setReportMonth(month);
            row.setGroupValues(groupValues);
            row.setColumnValues(columnValues);
            row.setCalculatedAt(LocalDateTime.now());

            // Неявний рівень «Відділення» для лікаря (за станом на цей місяць).
            if (doctorIsKey && representative != null && representative.getDoctorId() != null) {
                DoctorPlacementDto pl = placements.get(representative.getDoctorId());
                if (pl != null) {
                    row.setDepartmentName(pl.departmentName());
                    row.setDepartmentOrder(pl.departmentOrder());
                    row.setDoctorOrder(pl.doctorOrder());
                }
            }
            results.add(row);
        }

        aggregateRowRepo.saveAll(results);
    }

    /** Значення ключа групування; для лікаря — канонічне ПІБ з Кадрів (за doctorId), інакше сире поле. */
    private static Object groupValue(MedicalCase mc, String fieldKey, Map<UUID, String> doctorNames) {
        if (DOCTOR_FIELD_KEY.equals(fieldKey) && mc.getDoctorId() != null) {
            String canonical = doctorNames.get(mc.getDoctorId());
            if (canonical != null) return canonical;
        }
        return McFieldResolver.resolve(mc, fieldKey);
    }

    /** First non-null value of {@code fieldKey} across the group's medical cases (constant when fieldKey is a group key). */
    private Object firstNonNull(List<CalculatedReportRow> groupRows, Map<UUID, MedicalCase> casesById, String fieldKey) {
        for (CalculatedReportRow row : groupRows) {
            MedicalCase mc = casesById.get(row.getMedicalCaseId());
            if (mc == null) continue;
            Object v = McFieldResolver.resolve(mc, fieldKey);
            if (v != null) return v;
        }
        return null;
    }

    private static Object aggregate(List<CalculatedReportRow> groupRows, String aggFunc, UUID sourceColumnId) {
        if ("COUNT".equals(aggFunc)) return groupRows.size();
        if (sourceColumnId == null) return null;
        List<BigDecimal> values = new ArrayList<>();
        for (CalculatedReportRow row : groupRows) {
            BigDecimal bd = toBigDecimal(row.getColumnValues().get(sourceColumnId.toString()));
            if (bd != null) values.add(bd);
        }
        if (values.isEmpty()) return null;
        return switch (aggFunc) {
            case "SUM" -> values.stream().reduce(BigDecimal.ZERO, BigDecimal::add);
            case "MIN" -> values.stream().min(BigDecimal::compareTo).orElse(null);
            case "MAX" -> values.stream().max(BigDecimal::compareTo).orElse(null);
            case "AVG" -> values.stream().reduce(BigDecimal.ZERO, BigDecimal::add)
                    .divide(BigDecimal.valueOf(values.size()), 6, RoundingMode.HALF_UP);
            default -> null;
        };
    }

    private static BigDecimal toBigDecimal(Object v) {
        if (v == null) return null;
        if (v instanceof BigDecimal bd) return bd;
        if (v instanceof Number n) return new BigDecimal(n.toString());
        try {
            return new BigDecimal(v.toString());
        } catch (NumberFormatException e) {
            return null;
        }
    }

    @Override
    @Transactional(readOnly = true)
    public List<AggregateDisplayRowDto> getResults(UUID aggregateReportId, int yearFrom, int monthFrom, int yearTo, int monthTo) {
        List<AggregateReportRow> leaves = aggregateRowRepo.findByAggregateReportIdAndReportPeriodBetween(
                aggregateReportId, yearFrom * 100 + monthFrom, yearTo * 100 + monthTo);
        if (leaves.isEmpty()) return List.of();

        List<AggregateGroupKey> groupKeys = groupKeyRepo.findByAggregateReportIdOrderByKeyOrder(aggregateReportId);
        List<AggregateColumn> columns = aggregateColumnRepo.findByAggregateReportIdOrderByColumnOrder(aggregateReportId);
        return buildDisplayRows(leaves, groupKeys, columns);
    }

    // ── Ієрархічне відображення (Завдання 2) ─────────────────────────────────

    /** Вузол дерева групування. */
    private static final class Node {
        final String label;
        final int sortOrder;      // для відділення/лікаря — заданий порядок; інакше Integer.MAX_VALUE
        final boolean byLabel;    // сортувати за підписом (для звичайних ключів)
        final Map<String, Node> children = new LinkedHashMap<>();
        final List<AggregateReportRow> leaves = new ArrayList<>(); // лише для термінальних вузлів

        Node(String label, int sortOrder, boolean byLabel) {
            this.label = label; this.sortOrder = sortOrder; this.byLabel = byLabel;
        }
    }

    private record Segment(String label, int sortOrder, boolean byLabel) {}

    private List<AggregateDisplayRowDto> buildDisplayRows(List<AggregateReportRow> leaves,
                                                          List<AggregateGroupKey> groupKeys,
                                                          List<AggregateColumn> columns) {
        Node root = new Node("", 0, false);
        for (AggregateReportRow leaf : leaves) {
            Node cur = root;
            for (Segment seg : pathOf(leaf, groupKeys)) {
                cur = cur.children.computeIfAbsent(seg.label(),
                        l -> new Node(seg.label(), seg.sortOrder(), seg.byLabel()));
            }
            cur.leaves.add(leaf);
        }

        List<AggregateDisplayRowDto> out = new ArrayList<>();
        emitChildren(root, 0, columns, out);
        // Загальний підсумок (корінь має підрядки).
        out.add(new AggregateDisplayRowDto("GRAND_TOTAL", 0, "Усього", subtotal(leaves, columns)));
        return out;
    }

    /** Шлях листа = сегменти по ключах групування; перед ключем «Лікар» вставляється «Відділення». */
    private List<Segment> pathOf(AggregateReportRow leaf, List<AggregateGroupKey> groupKeys) {
        List<Segment> path = new ArrayList<>();
        for (AggregateGroupKey k : groupKeys) {
            if (DOCTOR_FIELD_KEY.equals(k.getFieldKey())) {
                String dept = leaf.getDepartmentName() != null ? leaf.getDepartmentName() : NO_DEPARTMENT;
                int deptOrder = leaf.getDepartmentOrder() != null ? leaf.getDepartmentOrder() : Integer.MAX_VALUE;
                path.add(new Segment(dept, deptOrder, false));
                String doc = display(leaf.getGroupValues().get(k.getFieldKey()));
                int docOrder = leaf.getDoctorOrder() != null ? leaf.getDoctorOrder() : Integer.MAX_VALUE;
                path.add(new Segment(doc, docOrder, false));
            } else {
                path.add(new Segment(display(leaf.getGroupValues().get(k.getFieldKey())), Integer.MAX_VALUE, true));
            }
        }
        return path;
    }

    private void emitChildren(Node parent, int depth, List<AggregateColumn> columns, List<AggregateDisplayRowDto> out) {
        List<Node> sorted = new ArrayList<>(parent.children.values());
        sorted.sort((a, b) -> {
            if (!a.byLabel && !b.byLabel && a.sortOrder != b.sortOrder) {
                return Integer.compare(a.sortOrder, b.sortOrder);
            }
            return a.label.compareToIgnoreCase(b.label);
        });
        for (Node child : sorted) {
            if (child.children.isEmpty()) {
                out.add(new AggregateDisplayRowDto("DATA", depth, child.label, combineLeaves(child.leaves, columns)));
            } else {
                out.add(new AggregateDisplayRowDto("GROUP", depth, child.label, Map.of()));
                emitChildren(child, depth + 1, columns, out);
                out.add(new AggregateDisplayRowDto("SUBTOTAL", depth, "Разом: " + child.label,
                        subtotal(collectLeaves(child), columns)));
            }
        }
    }

    private static List<AggregateReportRow> collectLeaves(Node node) {
        List<AggregateReportRow> acc = new ArrayList<>();
        collectLeaves(node, acc);
        return acc;
    }

    private static void collectLeaves(Node node, List<AggregateReportRow> acc) {
        acc.addAll(node.leaves);
        node.children.values().forEach(c -> collectLeaves(c, acc));
    }

    /** DATA-рядок: агрегати — комбінуються, решта — значення першого листа (однакові в межах групи). */
    private static Map<String, Object> combineLeaves(List<AggregateReportRow> leaves, List<AggregateColumn> columns) {
        Map<String, Object> values = new LinkedHashMap<>();
        for (AggregateColumn col : columns) {
            String id = col.getId().toString();
            if ("AGGREGATE".equals(col.getKind())) {
                values.put(id, combineAggregate(col.getAggFunc(), leaves, id));
            } else {
                Object v = null;
                for (AggregateReportRow r : leaves) {
                    Object x = r.getColumnValues().get(id);
                    if (x != null) { v = x; break; }
                }
                values.put(id, v);
            }
        }
        return values;
    }

    /** SUBTOTAL/GRAND_TOTAL: підсумовуються лише стовпці-агрегати; решта — порожні. */
    private static Map<String, Object> subtotal(List<AggregateReportRow> leaves, List<AggregateColumn> columns) {
        Map<String, Object> values = new LinkedHashMap<>();
        for (AggregateColumn col : columns) {
            if ("AGGREGATE".equals(col.getKind())) {
                values.put(col.getId().toString(), combineAggregate(col.getAggFunc(), leaves, col.getId().toString()));
            } else {
                values.put(col.getId().toString(), null);
            }
        }
        return values;
    }

    /** Комбінує значення стовпця-агрегата по листах: SUM/COUNT→сума, MIN→мін, MAX→макс, AVG→середнє. */
    private static Object combineAggregate(String aggFunc, List<AggregateReportRow> leaves, String columnId) {
        List<BigDecimal> vals = new ArrayList<>();
        for (AggregateReportRow r : leaves) {
            BigDecimal bd = toBigDecimal(r.getColumnValues().get(columnId));
            if (bd != null) vals.add(bd);
        }
        if (vals.isEmpty()) return null;
        return switch (aggFunc == null ? "SUM" : aggFunc) {
            case "MIN" -> vals.stream().min(BigDecimal::compareTo).orElse(null);
            case "MAX" -> vals.stream().max(BigDecimal::compareTo).orElse(null);
            case "AVG" -> vals.stream().reduce(BigDecimal.ZERO, BigDecimal::add)
                    .divide(BigDecimal.valueOf(vals.size()), 6, RoundingMode.HALF_UP);
            default -> vals.stream().reduce(BigDecimal.ZERO, BigDecimal::add); // SUM, COUNT
        };
    }

    private static String display(Object v) {
        return v == null ? "" : v.toString();
    }

    // ── Mapping helpers ──────────────────────────────────────────────────────

    private AggregateReportDto toAggregateReportDto(AggregateReport r) {
        String templateName = templateRepo.findById(r.getSourceTemplateId()).map(ReportTemplate::getName).orElse(null);
        return new AggregateReportDto(r.getId(), r.getName(), r.getSourceTemplateId(), templateName);
    }

    private AggregateColumnDto toAggregateColumnDto(AggregateColumn c) {
        return new AggregateColumnDto(c.getId(), c.getColumnOrder(), c.getDisplayName(), c.getKind(),
                c.getFieldKey(), c.getAttrAst(), c.getAggFunc(), c.getSourceColumnId(), c.getDerivedAst(), c.getConstValue());
    }
}
