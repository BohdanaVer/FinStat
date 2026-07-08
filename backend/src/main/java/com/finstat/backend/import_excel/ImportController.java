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
    ResponseEntity<List<DictionaryVariableDto>> getDictionary() {
        return ResponseEntity.ok(importService.getDictionary());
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

    @GetMapping("/adjustments")
    ResponseEntity<List<CaseAdjustmentDto>> getAdjustments(
            @RequestParam Integer year,
            @RequestParam Integer month) {
        return ResponseEntity.ok(importService.getAdjustments(year, month));
    }

    @GetMapping("/cases/stats")
    ResponseEntity<ImportStatsDto> getCasesStats() {
        return ResponseEntity.ok(importService.getCasesStats());
    }

    @GetMapping("/adjustments/stats")
    ResponseEntity<ImportStatsDto> getAdjustmentsStats() {
        return ResponseEntity.ok(importService.getAdjustmentsStats());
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

    @GetMapping("/cases")
    ResponseEntity<MedicalCasePage> getMedicalCases(
            @RequestParam Integer year,
            @RequestParam Integer month,
            @RequestParam(defaultValue = "") String doctorName,
            @RequestParam(defaultValue = "") String packageCode,
            @RequestParam(defaultValue = "") String mainDiagnosis,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size,
            @RequestParam(defaultValue = "reportYear") String sortBy,
            @RequestParam(defaultValue = "desc") String sortDir) {

        MedicalCaseFilter filter = new MedicalCaseFilter(year, month, doctorName, packageCode, mainDiagnosis);
        return ResponseEntity.ok(importService.getMedicalCases(filter, page, size, sortBy, sortDir));
    }
}
