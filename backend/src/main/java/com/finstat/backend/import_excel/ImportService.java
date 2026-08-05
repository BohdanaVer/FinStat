package com.finstat.backend.import_excel;

import com.finstat.backend.import_excel.dto.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.Optional;
import java.util.UUID;





public interface ImportService {

    List<TableTypeDto> getTableTypes();

    PreviewResponse preview(MultipartFile file);

    TriageResponse triage(MultipartFile file, Integer tableTypeId, int headerRowIndex);

    void saveMapping(MultipartFile file, SaveMappingRequest request);

    List<DictionaryVariableDto> getDictionary(String tableType);

    DictionaryVariableDto createDictionaryVariable(CreateDictionaryVariableRequest request);

    List<MappingRuleDto> getMappingRules(Integer tableTypeId);

    void deleteMappingRule(UUID id);

    // --- Мапінг лікарів ---
    DoctorTriageResponse doctorTriage(MultipartFile file, DoctorTriageRequest request);

    com.finstat.backend.hr.dto.DoctorDirectoryDto getDoctorsDirectory();

    com.finstat.backend.hr.dto.DoctorRefDto createMappedDoctor(CreateMappedDoctorRequest request);

    List<MedicalCaseDto> getMedicalCases(MedicalCaseFilter filter);

    List<MedicalCase> getCasesForPeriod(int year, int month);

    Optional<MedicalCase> getCaseById(UUID id);

    List<CaseAdjustmentDto> getAdjustments(int yearFrom, int monthFrom, int yearTo, int monthTo);

    ImportStatsDto getCasesStats();

    ImportStatsDto getAdjustmentsStats();

    ZvitStatsDto getZvitStats();

    void deleteCasesWithNoDate();

    void deleteCasesForMonth(int year, int month);

    void deleteAdjustmentsForMonth(int year, int month);

    void deleteCaseById(UUID id);

    MedicalCaseDto updateCase(UUID id, UpdateMedicalCaseRequest request);
}
