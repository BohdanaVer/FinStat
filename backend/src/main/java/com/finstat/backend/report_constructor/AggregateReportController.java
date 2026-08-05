package com.finstat.backend.report_constructor;

import com.finstat.backend.report_constructor.dto.*;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/aggregate-reports")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ASU') or hasRole('ADMIN')")
class AggregateReportController {

    private final AggregateReportService service;

    @GetMapping
    ResponseEntity<List<AggregateReportDto>> getAll() {
        return ResponseEntity.ok(service.getAll());
    }

    @PostMapping
    ResponseEntity<AggregateReportDto> create(@RequestBody CreateAggregateReportRequest req) {
        return ResponseEntity.ok(service.create(req));
    }

    @PutMapping("/{id}")
    ResponseEntity<AggregateReportDto> update(@PathVariable UUID id, @RequestBody UpdateAggregateReportRequest req) {
        return ResponseEntity.ok(service.update(id, req));
    }

    @DeleteMapping("/{id}")
    ResponseEntity<Void> delete(@PathVariable UUID id) {
        service.delete(id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{id}/group-keys")
    ResponseEntity<List<GroupKeyDto>> getGroupKeys(@PathVariable UUID id) {
        return ResponseEntity.ok(service.getGroupKeys(id));
    }

    @PutMapping("/{id}/group-keys")
    ResponseEntity<List<GroupKeyDto>> saveGroupKeys(@PathVariable UUID id, @RequestBody SaveGroupKeysRequest req) {
        return ResponseEntity.ok(service.saveGroupKeys(id, req));
    }

    @GetMapping("/{id}/columns")
    ResponseEntity<List<AggregateColumnDto>> getColumns(@PathVariable UUID id) {
        return ResponseEntity.ok(service.getColumns(id));
    }

    @PostMapping("/{id}/columns")
    ResponseEntity<AggregateColumnDto> addColumn(@PathVariable UUID id, @RequestBody CreateAggregateColumnRequest req) {
        return ResponseEntity.ok(service.addColumn(id, req));
    }

    @PutMapping("/{id}/columns/{cid}")
    ResponseEntity<AggregateColumnDto> updateColumn(@PathVariable UUID id, @PathVariable UUID cid,
                                                    @RequestBody UpdateAggregateColumnRequest req) {
        return ResponseEntity.ok(service.updateColumn(id, cid, req));
    }

    @DeleteMapping("/{id}/columns/{cid}")
    ResponseEntity<Void> deleteColumn(@PathVariable UUID id, @PathVariable UUID cid) {
        service.deleteColumn(cid);
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/{id}/columns/reorder")
    ResponseEntity<Void> reorderColumns(@PathVariable UUID id, @RequestBody ReorderAggregateColumnsRequest req) {
        service.reorderColumns(id, req);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/calculate")
    ResponseEntity<Void> calculate(@PathVariable UUID id, @RequestBody AggregateCalculateRequest req) {
        service.calculate(id, req);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/calculate-range")
    ResponseEntity<Void> calculateRange(@PathVariable UUID id, @RequestBody CalculateRangeRequest req) {
        service.calculateRange(id, req);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{id}/results")
    ResponseEntity<List<AggregateDisplayRowDto>> getResults(
            @PathVariable UUID id,
            @RequestParam int yearFrom,
            @RequestParam int monthFrom,
            @RequestParam int yearTo,
            @RequestParam int monthTo) {
        return ResponseEntity.ok(service.getResults(id, yearFrom, monthFrom, yearTo, monthTo));
    }
}
