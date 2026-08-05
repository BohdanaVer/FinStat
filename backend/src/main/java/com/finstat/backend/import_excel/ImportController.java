package com.finstat.backend.import_excel;

import com.finstat.backend.import_excel.dto.*;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/import")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ASU') or hasRole('ADMIN')")
class ImportController {

    private final ImportService importService;

    @GetMapping("/table-types")
    ResponseEntity<List<TableTypeDto>> getTableTypes() {
        return ResponseEntity.ok(importService.getTableTypes());
    }

    @PostMapping("/preview")
    ResponseEntity<PreviewResponse> preview(@RequestParam("file") MultipartFile file) {
        return ResponseEntity.ok(importService.preview(file));
    }

    @PostMapping("/triage")
    ResponseEntity<TriageResponse> triage(
            @RequestParam("file") MultipartFile file,
            @RequestParam("tableTypeId") Integer tableTypeId,
            @RequestParam("headerRowIndex") int headerRowIndex) {
        return ResponseEntity.ok(importService.triage(file, tableTypeId, headerRowIndex));
    }

    @PostMapping("/mapping")
    ResponseEntity<Void> saveMapping(
            @RequestParam("file") MultipartFile file,
            @RequestPart("request") SaveMappingRequest request) {
        importService.saveMapping(file, request);
        return ResponseEntity.ok().build();
    }

    @GetMapping("/dictionary")
    ResponseEntity<List<DictionaryVariableDto>> getDictionary(
            @RequestParam(required = false) String tableType) {
        return ResponseEntity.ok(importService.getDictionary(tableType));
    }

    @PostMapping("/dictionary")
    ResponseEntity<DictionaryVariableDto> createDictionaryVariable(
            @RequestBody CreateDictionaryVariableRequest request) {
        return ResponseEntity.ok(importService.createDictionaryVariable(request));
    }

    @GetMapping("/mapping-rules")
    ResponseEntity<List<MappingRuleDto>> getMappingRules(
            @RequestParam("tableTypeId") Integer tableTypeId) {
        return ResponseEntity.ok(importService.getMappingRules(tableTypeId));
    }

    @DeleteMapping("/mapping-rules/{id}")
    ResponseEntity<Void> deleteMappingRule(@PathVariable UUID id) {
        importService.deleteMappingRule(id);
        return ResponseEntity.noContent().build();
    }

    // --- Мапінг лікарів ---

    @PostMapping("/doctor-triage")
    ResponseEntity<DoctorTriageResponse> doctorTriage(
            @RequestParam("file") MultipartFile file,
            @RequestPart("request") DoctorTriageRequest request) {
        return ResponseEntity.ok(importService.doctorTriage(file, request));
    }

    @GetMapping("/doctors-directory")
    ResponseEntity<com.finstat.backend.hr.dto.DoctorDirectoryDto> getDoctorsDirectory() {
        return ResponseEntity.ok(importService.getDoctorsDirectory());
    }

    @PostMapping("/doctors")
    ResponseEntity<com.finstat.backend.hr.dto.DoctorRefDto> createMappedDoctor(
            @RequestBody CreateMappedDoctorRequest request) {
        return ResponseEntity.ok(importService.createMappedDoctor(request));
    }

    @GetMapping("/adjustments")
    ResponseEntity<List<CaseAdjustmentDto>> getAdjustments(
            @RequestParam Integer yearFrom,
            @RequestParam Integer monthFrom,
            @RequestParam Integer yearTo,
            @RequestParam Integer monthTo) {
        return ResponseEntity.ok(importService.getAdjustments(yearFrom, monthFrom, yearTo, monthTo));
    }

    @GetMapping("/cases/stats")
    ResponseEntity<ImportStatsDto> getCasesStats() {
        return ResponseEntity.ok(importService.getCasesStats());
    }

    @GetMapping("/adjustments/stats")
    ResponseEntity<ImportStatsDto> getAdjustmentsStats() {
        return ResponseEntity.ok(importService.getAdjustmentsStats());
    }

    @GetMapping("/zvit-stats")
    ResponseEntity<ZvitStatsDto> getZvitStats() {
        return ResponseEntity.ok(importService.getZvitStats());
    }

    @DeleteMapping("/cases/no-date")
    ResponseEntity<Void> deleteCasesWithNoDate() {
        importService.deleteCasesWithNoDate();
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/cases")
    ResponseEntity<Void> deleteCasesForMonth(
            @RequestParam Integer year,
            @RequestParam Integer month) {
        importService.deleteCasesForMonth(year, month);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/adjustments")
    ResponseEntity<Void> deleteAdjustmentsForMonth(
            @RequestParam Integer year,
            @RequestParam Integer month) {
        importService.deleteAdjustmentsForMonth(year, month);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/cases/{id}")
    ResponseEntity<Void> deleteCaseById(@PathVariable UUID id) {
        importService.deleteCaseById(id);
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/cases/{id}")
    ResponseEntity<MedicalCaseDto> updateCase(
            @PathVariable UUID id,
            @RequestBody UpdateMedicalCaseRequest request) {
        return ResponseEntity.ok(importService.updateCase(id, request));
    }

    @GetMapping("/cases")
    ResponseEntity<List<MedicalCaseDto>> getMedicalCases(
            @RequestParam(required = false) Integer yearFrom,
            @RequestParam(required = false) Integer monthFrom,
            @RequestParam(required = false) Integer yearTo,
            @RequestParam(required = false) Integer monthTo,
            @RequestParam(defaultValue = "false") boolean noDate) {

        MedicalCaseFilter filter = new MedicalCaseFilter(yearFrom, monthFrom, yearTo, monthTo, noDate);
        return ResponseEntity.ok(importService.getMedicalCases(filter));
    }
}
