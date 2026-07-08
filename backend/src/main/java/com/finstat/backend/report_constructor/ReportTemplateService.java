package com.finstat.backend.report_constructor;

import com.finstat.backend.report_constructor.dto.*;

import java.util.List;
import java.util.UUID;

public interface ReportTemplateService {

    List<TemplateDto> getAll();

    TemplateDto create(CreateTemplateRequest req);

    TemplateDto update(UUID id, UpdateTemplateRequest req);

    void delete(UUID id);

    List<ColumnDto> getColumns(UUID templateId);

    ColumnDto addColumn(UUID templateId, CreateColumnRequest req);

    ColumnDto updateColumn(UUID templateId, UUID columnId, UpdateColumnRequest req);

    void deleteColumn(UUID columnId);

    void reorderColumns(UUID templateId, ReorderColumnsRequest req);

    void saveFormula(UUID columnId, SaveFormulaRequest req);

    void deleteFormulaPeriod(UUID periodId);

    List<RemarkDto> getRemarks(UUID templateId);

    RemarkDto addRemark(UUID templateId, CreateRemarkRequest req);

    RemarkDto updateRemark(UUID remarkId, CreateRemarkRequest req);

    void deleteRemark(UUID remarkId);

    void saveRemarkCondition(UUID remarkId, String packageCode, SaveRemarkConditionRequest req);

    void calculate(UUID templateId, CalculateRequest req);

    CalculatedRowPage getResults(UUID templateId, int year, int month, int page, int size);
}
