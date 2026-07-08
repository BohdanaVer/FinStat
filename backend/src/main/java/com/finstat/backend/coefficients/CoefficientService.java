package com.finstat.backend.coefficients;

import com.finstat.backend.coefficients.dto.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

public interface CoefficientService {

    // Definition CRUD
    List<CoefficientDefinitionDto> getByPackage(String packageCode);

    CoefficientDefinitionDto create(CreateCoefficientRequest req);

    CoefficientDefinitionDto updateMeta(UUID id, UpdateCoefficientMetaRequest req);

    void deactivate(UUID id, DeleteCoefficientRequest req);

    void activate(UUID id);

    void hardDelete(UUID id);

    // Scalar periods
    List<ScalarPeriodDto> getScalarPeriods(UUID coeffId);

    void changeScalarValue(UUID coeffId, PeriodChangeRequest req);

    void editPeriodBoundary(UUID periodId, EditPeriodBoundaryRequest req);

    void editPeriodValue(UUID periodId, EditPeriodValueRequest req);

    // Text periods
    List<TextPeriodDto> getTextPeriods(UUID coeffId);

    void changeTextValue(UUID coeffId, TextPeriodChangeRequest req);

    void editTextPeriodBoundary(UUID periodId, EditPeriodBoundaryRequest req);

    void editTextPeriodValue(UUID periodId, EditTextPeriodValueRequest req);

    // Map/List entries
    List<MapEntryDto> getMapEntries(UUID coeffId);

    void deleteMapEntry(UUID coeffId, UUID entryId);

    void deleteMapPeriod(UUID coeffId, UUID entryId, UUID periodId);

    void editMapPeriodBoundary(UUID entryId, UUID periodId, EditPeriodBoundaryRequest req);

    void editMapPeriodValues(UUID periodId, EditMapPeriodValuesRequest req);

    MapPasteDiffResponse previewPaste(UUID coeffId, MapPasteRequest req);

    void applyPaste(UUID coeffId, MapPasteApplyRequest req);

    // Sharing
    CoefficientDefinitionDto shareToPackage(UUID coeffId, ShareCoefficientRequest req);

    // Used by FormulaEngine in report_constructor module
    BigDecimal getScalarValue(String packageCode, String internalKey, String targetPeriod);

    String getTextValue(String packageCode, String internalKey, String targetPeriod);

    BigDecimal getMapValue(String packageCode, String internalKey, String mapKey, String valueField, String targetPeriod);

    boolean isInList(String packageCode, String internalKey, String mapKey, String targetPeriod);

    List<String> getActiveMapKeys(String packageCode, String internalKey, String targetPeriod);
}
