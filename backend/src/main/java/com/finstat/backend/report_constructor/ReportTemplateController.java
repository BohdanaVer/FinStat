package com.finstat.backend.report_constructor;

import com.finstat.backend.report_constructor.dto.*;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/report-templates")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ASU') or hasRole('ADMIN')")
class ReportTemplateController {

    private final ReportTemplateService templateService;

    // ── Templates ─────────────────────────────────────────────────────────────

    @GetMapping
    ResponseEntity<List<TemplateDto>> getAll() {
        return ResponseEntity.ok(templateService.getAll());
    }

    @PostMapping
    ResponseEntity<TemplateDto> create(@RequestBody CreateTemplateRequest req) {
        return ResponseEntity.ok(templateService.create(req));
    }

    @PutMapping("/{id}")
    ResponseEntity<TemplateDto> update(@PathVariable UUID id, @RequestBody UpdateTemplateRequest req) {
        return ResponseEntity.ok(templateService.update(id, req));
    }

    @DeleteMapping("/{id}")
    ResponseEntity<Void> delete(@PathVariable UUID id) {
        templateService.delete(id);
        return ResponseEntity.noContent().build();
    }

    // ── Columns ───────────────────────────────────────────────────────────────

    @GetMapping("/{id}/columns")
    ResponseEntity<List<ColumnDto>> getColumns(@PathVariable UUID id) {
        return ResponseEntity.ok(templateService.getColumns(id));
    }

    @PostMapping("/{id}/columns")
    ResponseEntity<ColumnDto> addColumn(@PathVariable UUID id, @RequestBody CreateColumnRequest req) {
        return ResponseEntity.ok(templateService.addColumn(id, req));
    }

    @PutMapping("/{id}/columns/{cid}")
    ResponseEntity<ColumnDto> updateColumn(@PathVariable UUID id, @PathVariable UUID cid,
                                           @RequestBody UpdateColumnRequest req) {
        return ResponseEntity.ok(templateService.updateColumn(id, cid, req));
    }

    @DeleteMapping("/{id}/columns/{cid}")
    ResponseEntity<Void> deleteColumn(@PathVariable UUID id, @PathVariable UUID cid) {
        templateService.deleteColumn(cid);
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/{id}/columns/reorder")
    ResponseEntity<Void> reorderColumns(@PathVariable UUID id, @RequestBody ReorderColumnsRequest req) {
        templateService.reorderColumns(id, req);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/columns/{cid}/formula")
    ResponseEntity<Void> saveFormula(@PathVariable UUID id, @PathVariable UUID cid,
                                     @RequestBody SaveFormulaRequest req) {
        templateService.saveFormula(cid, req);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/{id}/columns/{cid}/formula/{pid}")
    ResponseEntity<Void> deleteFormulaPeriod(@PathVariable UUID id, @PathVariable UUID cid,
                                              @PathVariable UUID pid) {
        templateService.deleteFormulaPeriod(pid);
        return ResponseEntity.noContent().build();
    }

    // ── Remarks ───────────────────────────────────────────────────────────────

    @GetMapping("/{id}/remarks")
    ResponseEntity<List<RemarkDto>> getRemarks(@PathVariable UUID id) {
        return ResponseEntity.ok(templateService.getRemarks(id));
    }

    @PostMapping("/{id}/remarks")
    ResponseEntity<RemarkDto> addRemark(@PathVariable UUID id, @RequestBody CreateRemarkRequest req) {
        return ResponseEntity.ok(templateService.addRemark(id, req));
    }

    @PutMapping("/{id}/remarks/{rid}")
    ResponseEntity<RemarkDto> updateRemark(@PathVariable UUID id, @PathVariable UUID rid,
                                           @RequestBody CreateRemarkRequest req) {
        return ResponseEntity.ok(templateService.updateRemark(rid, req));
    }

    @DeleteMapping("/{id}/remarks/{rid}")
    ResponseEntity<Void> deleteRemark(@PathVariable UUID id, @PathVariable UUID rid) {
        templateService.deleteRemark(rid);
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/{id}/remarks/{rid}/package/{pkg}")
    ResponseEntity<Void> saveRemarkCondition(@PathVariable UUID id, @PathVariable UUID rid,
                                              @PathVariable String pkg,
                                              @RequestBody SaveRemarkConditionRequest req) {
        templateService.saveRemarkCondition(rid, pkg, req);
        return ResponseEntity.noContent().build();
    }

    // ── Calculation ───────────────────────────────────────────────────────────

    @PostMapping("/{id}/calculate")
    ResponseEntity<Void> calculate(@PathVariable UUID id, @RequestBody CalculateRequest req) {
        templateService.calculate(id, req);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/calculate-range")
    ResponseEntity<Void> calculateRange(@PathVariable UUID id, @RequestBody CalculateRangeRequest req) {
        templateService.calculateRange(id, req);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{id}/results")
    ResponseEntity<List<CalculatedRowDto>> getResults(
            @PathVariable UUID id,
            @RequestParam int yearFrom,
            @RequestParam int monthFrom,
            @RequestParam int yearTo,
            @RequestParam int monthTo) {
        return ResponseEntity.ok(templateService.getResults(id, yearFrom, monthFrom, yearTo, monthTo));
    }
}
