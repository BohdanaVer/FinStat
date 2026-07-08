package com.finstat.backend.report_constructor;

import com.finstat.backend.import_excel.ImportService;
import com.finstat.backend.import_excel.MedicalCase;
import com.finstat.backend.report_constructor.dto.*;
import org.springframework.transaction.annotation.Transactional;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.expression.Expression;
import org.springframework.expression.EvaluationContext;
import org.springframework.expression.ExpressionParser;
import org.springframework.expression.spel.standard.SpelExpressionParser;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Slf4j
@Service
@Transactional
@RequiredArgsConstructor
class ReportTemplateServiceImpl implements ReportTemplateService {

    private final ReportTemplateRepository templateRepo;
    private final ReportColumnRepository columnRepo;
    private final ColumnFormulaPeriodRepository formulaPeriodRepo;
    private final ReportRemarkRepository remarkRepo;
    private final RemarkPackageConditionRepository conditionRepo;
    private final CalculatedReportRowRepository calculatedRowRepo;
    private final FormulaEngine formulaEngine;
    private final ImportService importService;
    private final ExpressionParser parser = new SpelExpressionParser();

    // ── Templates ────────────────────────────────────────────────────────────

    @Override
    public List<TemplateDto> getAll() {
        return templateRepo.findAll().stream()
                .map(this::toTemplateDto)
                .toList();
    }

    @Override
    public TemplateDto create(CreateTemplateRequest req) {
        ReportTemplate template = new ReportTemplate();
        template.setName(req.name());
        return toTemplateDto(templateRepo.save(template));
    }

    @Override
    public TemplateDto update(UUID id, UpdateTemplateRequest req) {
        ReportTemplate template = templateRepo.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Template not found: " + id));

        if (req.name() != null) {
            template.setName(req.name());
        }
        if (req.isMain() != null) {
            if (Boolean.TRUE.equals(req.isMain())) {
                templateRepo.clearAllMain();
                template.setMain(true);
            } else {
                template.setMain(false);
            }
        }
        if (req.rowFilterExpr() != null) {
            template.setRowFilterExpr(req.rowFilterExpr().isBlank() ? null : req.rowFilterExpr());
        }
        template.setRowFilterAst(req.rowFilterAst());

        return toTemplateDto(templateRepo.save(template));
    }

    @Override
    public void delete(UUID id) {
        if (!templateRepo.existsById(id)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Template not found: " + id);
        }
        templateRepo.deleteById(id);
    }

    // ── Columns ───────────────────────────────────────────────────────────────

    @Override
    public List<ColumnDto> getColumns(UUID templateId) {
        return columnRepo.findByTemplateIdOrderByColumnOrder(templateId).stream()
                .map(this::toColumnDto)
                .toList();
    }

    @Override
    public ColumnDto addColumn(UUID templateId, CreateColumnRequest req) {
        if (!templateRepo.existsById(templateId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Template not found: " + templateId);
        }
        int maxOrder = columnRepo.findMaxColumnOrder(templateId);
        ReportColumn column = new ReportColumn();
        column.setTemplateId(templateId);
        column.setColumnOrder(maxOrder + 1);
        column.setDisplayName(req.displayName());
        column.setColumnType(req.columnType());
        column.setSourceKey(req.sourceKey());
        return toColumnDto(columnRepo.save(column));
    }

    @Override
    public ColumnDto updateColumn(UUID templateId, UUID columnId, UpdateColumnRequest req) {
        ReportColumn column = columnRepo.findById(columnId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Column not found: " + columnId));
        if (!column.getTemplateId().equals(templateId)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Column does not belong to template");
        }
        if (req.displayName() != null) column.setDisplayName(req.displayName());
        if (req.sourceKey() != null) column.setSourceKey(req.sourceKey());
        return toColumnDto(columnRepo.save(column));
    }

    @Override
    public void deleteColumn(UUID columnId) {
        if (!columnRepo.existsById(columnId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Column not found: " + columnId);
        }
        formulaPeriodRepo.deleteByColumnId(columnId);
        columnRepo.deleteById(columnId);
    }

    @Override
    public void reorderColumns(UUID templateId, ReorderColumnsRequest req) {
        List<ReportColumn> columns = columnRepo.findByTemplateIdOrderByColumnOrder(templateId);
        Map<UUID, ReportColumn> columnMap = columns.stream()
                .collect(Collectors.toMap(ReportColumn::getId, c -> c));

        for (ReorderColumnsRequest.ColumnOrderItem item : req.items()) {
            ReportColumn col = columnMap.get(item.columnId());
            if (col != null) {
                col.setColumnOrder(item.newOrder());
            }
        }
        columnRepo.saveAll(columns);
    }

    @Override
    public void deleteFormulaPeriod(UUID periodId) {
        if (!formulaPeriodRepo.existsById(periodId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Formula period not found: " + periodId);
        }
        formulaPeriodRepo.deleteById(periodId);
    }

    @Override
    public void saveFormula(UUID columnId, SaveFormulaRequest req) {
        if (!columnRepo.existsById(columnId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Column not found: " + columnId);
        }
        String pkg     = req.packageCode();
        String newFrom = req.validFrom();
        String newTo   = req.validTo();

        if (newTo == null) {
            // Open-ended: delete all later periods, trim any left-crossing one
            formulaPeriodRepo.deleteAll(
                formulaPeriodRepo.findByColumnIdAndPackageCodeAndValidFromGreaterThanEqual(columnId, pkg, newFrom)
            );
            formulaPeriodRepo.findLeftCrossing(columnId, pkg, newFrom).stream().findFirst()
                    .ifPresent(p -> {
                        p.setValidTo(FormulaPeriodUtils.prevMonth(newFrom));
                        formulaPeriodRepo.save(p);
                    });
        } else {
            // Bounded: same algorithm as scalar coefficients
            Optional<ColumnFormulaPeriod> spanning = formulaPeriodRepo
                    .findLeftCrossing(columnId, pkg, newFrom).stream().findFirst()
                    .filter(p -> p.getValidTo() == null || FormulaPeriodUtils.compare(p.getValidTo(), newTo) > 0);

            spanning.ifPresent(p -> {
                String oldTo  = p.getValidTo();
                String oldExpr = p.getFormulaExpression();
                Map<String, Object> oldAst = p.getFormulaAst();
                p.setValidTo(FormulaPeriodUtils.prevMonth(newFrom));
                formulaPeriodRepo.save(p);
                ColumnFormulaPeriod tail = buildFormulaPeriod(columnId, pkg,
                        FormulaPeriodUtils.nextMonth(newTo), oldTo, oldExpr, oldAst);
                formulaPeriodRepo.save(tail);
            });

            if (spanning.isEmpty()) {
                formulaPeriodRepo.findLeftCrossing(columnId, pkg, newFrom).stream().findFirst()
                        .ifPresent(p -> {
                            p.setValidTo(FormulaPeriodUtils.prevMonth(newFrom));
                            formulaPeriodRepo.save(p);
                        });
                formulaPeriodRepo.findRightCrossing(columnId, pkg, newFrom, newTo).stream().findFirst()
                        .ifPresent(p -> {
                            p.setValidFrom(FormulaPeriodUtils.nextMonth(newTo));
                            formulaPeriodRepo.save(p);
                        });
            }

            formulaPeriodRepo.deleteAll(formulaPeriodRepo.findInsideRange(columnId, pkg, newFrom, newTo));
        }

        formulaPeriodRepo.save(buildFormulaPeriod(columnId, pkg, newFrom, newTo,
                req.formulaExpression(), req.formulaAst()));
    }

    private ColumnFormulaPeriod buildFormulaPeriod(UUID columnId, String pkg,
                                                    String validFrom, String validTo,
                                                    String expression, Map<String, Object> ast) {
        ColumnFormulaPeriod p = new ColumnFormulaPeriod();
        p.setColumnId(columnId);
        p.setPackageCode(pkg);
        p.setValidFrom(validFrom);
        p.setValidTo(validTo);
        p.setFormulaExpression(expression);
        p.setFormulaAst(ast);
        return p;
    }

    // ── Remarks ───────────────────────────────────────────────────────────────

    @Override
    public List<RemarkDto> getRemarks(UUID templateId) {
        return remarkRepo.findByTemplateIdOrderByDisplayOrder(templateId).stream()
                .map(this::toRemarkDto)
                .toList();
    }

    @Override
    public RemarkDto addRemark(UUID templateId, CreateRemarkRequest req) {
        if (!templateRepo.existsById(templateId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Template not found: " + templateId);
        }
        List<ReportRemark> existing = remarkRepo.findByTemplateIdOrderByDisplayOrder(templateId);
        int nextOrder = existing.isEmpty() ? 0 : existing.get(existing.size() - 1).getDisplayOrder() + 1;

        ReportRemark remark = new ReportRemark();
        remark.setTemplateId(templateId);
        remark.setName(req.name());
        remark.setDisplayOrder(nextOrder);
        return toRemarkDto(remarkRepo.save(remark));
    }

    @Override
    public RemarkDto updateRemark(UUID remarkId, CreateRemarkRequest req) {
        ReportRemark remark = remarkRepo.findById(remarkId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Remark not found: " + remarkId));
        remark.setName(req.name());
        return toRemarkDto(remarkRepo.save(remark));
    }

    @Override
    public void deleteRemark(UUID remarkId) {
        if (!remarkRepo.existsById(remarkId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Remark not found: " + remarkId);
        }
        conditionRepo.findByRemarkId(remarkId).forEach(c -> conditionRepo.deleteById(c.getId()));
        remarkRepo.deleteById(remarkId);
    }

    @Override
    public void saveRemarkCondition(UUID remarkId, String packageCode, SaveRemarkConditionRequest req) {
        if (!remarkRepo.existsById(remarkId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Remark not found: " + remarkId);
        }
        RemarkPackageCondition cond = conditionRepo
                .findByRemarkIdAndPackageCode(remarkId, packageCode)
                .orElse(new RemarkPackageCondition());

        cond.setRemarkId(remarkId);
        cond.setPackageCode(packageCode);
        cond.setNeverAppears(req.neverAppears());
        cond.setConditionExpression(req.conditionExpression());
        cond.setConditionAst(req.conditionAst());
        conditionRepo.save(cond);
    }

    // ── Calculation ───────────────────────────────────────────────────────────

    @Override
    public void calculate(UUID templateId, CalculateRequest req) {
        int year = req.year();
        int month = req.month();
        String targetPeriod = String.format("%04d-%02d", year, month);

        ReportTemplate template = templateRepo.findById(templateId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Template not found: " + templateId));

        List<ReportColumn> columns = columnRepo.findByTemplateIdOrderByColumnOrder(templateId);
        List<ReportRemark> remarks = remarkRepo.findByTemplateIdOrderByDisplayOrder(templateId);

        List<MedicalCase> cases = importService.getCasesForPeriod(year, month);
        if (cases.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Немає даних за " + targetPeriod);
        }

        // Pre-compile formulas: key = "columnId:packageCode" → compiled Expression
        Map<String, Expression> compiledFormulas = new HashMap<>();
        for (ReportColumn col : columns) {
            if (!"CALCULATED".equals(col.getColumnType())) continue;
            List<ColumnFormulaPeriod> allPeriods = formulaPeriodRepo.findByColumnId(col.getId());
            Set<String> packages = allPeriods.stream()
                    .map(ColumnFormulaPeriod::getPackageCode)
                    .collect(Collectors.toSet());
            for (String pkg : packages) {
                formulaPeriodRepo.findActiveAt(col.getId(), pkg, targetPeriod).ifPresent(p -> {
                    try {
                        Expression expr = parser.parseExpression(p.getFormulaExpression());
                        compiledFormulas.put(col.getId() + ":" + pkg, expr);
                    } catch (Exception e) {
                        log.warn("Failed to compile formula for column {} / package {}: {}", col.getId(), pkg, e.getMessage());
                    }
                });
            }
        }

        // Pre-compile remark conditions: key = "remarkId:packageCode" → compiled Expression
        Map<String, Expression> compiledConditions = new HashMap<>();
        for (ReportRemark remark : remarks) {
            List<RemarkPackageCondition> conditions = conditionRepo.findByRemarkId(remark.getId());
            for (RemarkPackageCondition cond : conditions) {
                if (!cond.isNeverAppears() && cond.getConditionExpression() != null) {
                    try {
                        Expression expr = parser.parseExpression(cond.getConditionExpression());
                        compiledConditions.put(remark.getId() + ":" + cond.getPackageCode(), expr);
                    } catch (Exception e) {
                        log.warn("Failed to compile condition for remark {} / package {}: {}", remark.getId(), cond.getPackageCode(), e.getMessage());
                    }
                }
            }
        }

        // Delete existing results for this template + period
        calculatedRowRepo.deleteByTemplateIdAndReportYearAndReportMonth(templateId, year, month);

        // Process each medical case
        List<CalculatedReportRow> results = new ArrayList<>();
        for (MedicalCase mc : cases) {
            String pkg = mc.getPackageCode();
            EvaluationContext ctx = formulaEngine.buildContext(mc, pkg, targetPeriod);

            // Apply row filter
            if (template.getRowFilterExpr() != null && !template.getRowFilterExpr().isBlank()) {
                boolean passes = formulaEngine.evaluateBoolean(template.getRowFilterExpr(), ctx);
                if (!passes) continue;
            }

            // Calculate column values
            Map<String, Object> columnValues = new HashMap<>();
            for (ReportColumn col : columns) {
                Object value = switch (col.getColumnType()) {
                    case "RAW_DECODING", "RAW_REPORT" -> getMcField(mc, col.getSourceKey());
                    case "CALCULATED" -> {
                        Expression expr = compiledFormulas.get(col.getId() + ":" + pkg);
                        yield expr != null ? formulaEngine.evaluate(expr, ctx) : null;
                    }
                    default -> null;
                };
                columnValues.put(col.getId().toString(), value);
            }

            // Evaluate remarks
            Map<String, Object> remarksFlags = new HashMap<>();
            List<String> remarksList = new ArrayList<>();
            for (ReportRemark remark : remarks) {
                Optional<RemarkPackageCondition> cond = conditionRepo.findByRemarkIdAndPackageCode(remark.getId(), pkg);
                boolean active = false;
                if (cond.isPresent()) {
                    if (cond.get().isNeverAppears()) {
                        active = false;
                    } else {
                        Expression expr = compiledConditions.get(remark.getId() + ":" + pkg);
                        active = expr != null && formulaEngine.evaluateBoolean(expr.getExpressionString(), ctx);
                    }
                }
                remarksFlags.put(remark.getId().toString(), active);
                if (active) remarksList.add(remark.getName());
            }

            CalculatedReportRow row = new CalculatedReportRow();
            row.setTemplateId(templateId);
            row.setMedicalCaseId(mc.getId());
            row.setReportYear(year);
            row.setReportMonth(month);
            row.setColumnValues(columnValues);
            row.setRemarksFlags(remarksFlags);
            row.setRemarksList(remarksList.toArray(String[]::new));
            row.setCalculatedAt(LocalDateTime.now());
            results.add(row);
        }

        calculatedRowRepo.saveAll(results);
    }

    @Override
    public CalculatedRowPage getResults(UUID templateId, int year, int month, int page, int size) {
        Page<CalculatedReportRow> pageResult = calculatedRowRepo
                .findByTemplateIdAndReportYearAndReportMonth(templateId, year, month, PageRequest.of(page, size));

        List<CalculatedRowDto> content = pageResult.getContent().stream()
                .map(row -> {
                    MedicalCase mc = importService.getCaseById(row.getMedicalCaseId()).orElse(null);
                    String idEmz = mc != null ? mc.getIdEmz() : null;
                    String doctorName = mc != null ? mc.getDoctorName() : null;
                    String packageCode = mc != null ? mc.getPackageCode() : null;
                    return new CalculatedRowDto(
                            row.getId(), row.getMedicalCaseId(), idEmz, doctorName, packageCode,
                            row.getColumnValues(), row.getRemarksFlags(), row.getRemarksList());
                })
                .toList();

        return new CalculatedRowPage(content, pageResult.getTotalElements(), pageResult.getTotalPages(), page, size);
    }

    // ── Mapping helpers ───────────────────────────────────────────────────────

    private Object getMcField(MedicalCase mc, String sourceKey) {
        if (sourceKey == null) return null;
        Map<String, Object> coreFields = mc.toCoreFieldMap();
        if (coreFields.containsKey(sourceKey)) return coreFields.get(sourceKey);
        Map<String, Object> dynamicData = mc.getDynamicData();
        return dynamicData != null ? dynamicData.get(sourceKey) : null;
    }

    private TemplateDto toTemplateDto(ReportTemplate t) {
        return new TemplateDto(t.getId(), t.getName(), t.isMain(), t.getRowFilterExpr(), t.getRowFilterAst());
    }

    private ColumnDto toColumnDto(ReportColumn col) {
        List<FormulaPeriodDto> periods = formulaPeriodRepo.findByColumnId(col.getId()).stream()
                .map(p -> new FormulaPeriodDto(p.getId(), p.getPackageCode(), p.getValidFrom(), p.getValidTo(),
                        p.getFormulaExpression(), p.getFormulaAst()))
                .toList();
        return new ColumnDto(col.getId(), col.getColumnOrder(), col.getDisplayName(), col.getColumnType(),
                col.getSourceKey(), periods);
    }

    private RemarkDto toRemarkDto(ReportRemark r) {
        List<RemarkConditionDto> conditions = conditionRepo.findByRemarkId(r.getId()).stream()
                .map(c -> new RemarkConditionDto(c.getId(), c.getPackageCode(), c.isNeverAppears(),
                        c.getConditionExpression(), c.getConditionAst()))
                .toList();
        return new RemarkDto(r.getId(), r.getName(), r.getDisplayOrder() != null ? r.getDisplayOrder() : 0, conditions);
    }
}
