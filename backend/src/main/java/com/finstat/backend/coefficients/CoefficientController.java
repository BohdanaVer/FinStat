package com.finstat.backend.coefficients;

import com.finstat.backend.coefficients.dto.*;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/coefficients")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ASU') or hasRole('ADMIN')")
class CoefficientController {

    private final CoefficientService coefficientService;

    // -------------------------------------------------------------------------
    // Definition endpoints
    // -------------------------------------------------------------------------

    @GetMapping
    ResponseEntity<List<CoefficientDefinitionDto>> getByPackage(@RequestParam String packageCode) {
        return ResponseEntity.ok(coefficientService.getByPackage(packageCode));
    }

    @PostMapping
    ResponseEntity<CoefficientDefinitionDto> create(@RequestBody CreateCoefficientRequest req) {
        return ResponseEntity.ok(coefficientService.create(req));
    }

    @PutMapping("/{id}")
    ResponseEntity<CoefficientDefinitionDto> updateMeta(
            @PathVariable UUID id,
            @RequestBody UpdateCoefficientMetaRequest req) {
        return ResponseEntity.ok(coefficientService.updateMeta(id, req));
    }

    @PostMapping("/{id}/deactivate")
    ResponseEntity<Void> deactivate(
            @PathVariable UUID id,
            @RequestBody DeleteCoefficientRequest req) {
        coefficientService.deactivate(id, req);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/activate")
    ResponseEntity<Void> activate(@PathVariable UUID id) {
        coefficientService.activate(id);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/{id}")
    ResponseEntity<Void> hardDelete(@PathVariable UUID id) {
        coefficientService.hardDelete(id);
        return ResponseEntity.noContent().build();
    }

    // -------------------------------------------------------------------------
    // Scalar period endpoints
    // -------------------------------------------------------------------------

    @GetMapping("/{id}/periods")
    ResponseEntity<List<ScalarPeriodDto>> getScalarPeriods(@PathVariable UUID id) {
        return ResponseEntity.ok(coefficientService.getScalarPeriods(id));
    }

    @PostMapping("/{id}/periods")
    ResponseEntity<Void> changeScalarValue(
            @PathVariable UUID id,
            @RequestBody PeriodChangeRequest req) {
        coefficientService.changeScalarValue(id, req);
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/{id}/periods/{pid}/boundary")
    ResponseEntity<Void> editPeriodBoundary(
            @PathVariable UUID id,
            @PathVariable UUID pid,
            @RequestBody EditPeriodBoundaryRequest req) {
        coefficientService.editPeriodBoundary(pid, req);
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/{id}/periods/{pid}/value")
    ResponseEntity<Void> editPeriodValue(
            @PathVariable UUID id,
            @PathVariable UUID pid,
            @RequestBody EditPeriodValueRequest req) {
        coefficientService.editPeriodValue(pid, req);
        return ResponseEntity.noContent().build();
    }

    // -------------------------------------------------------------------------
    // Text period endpoints
    // -------------------------------------------------------------------------

    @GetMapping("/{id}/text-periods")
    ResponseEntity<List<TextPeriodDto>> getTextPeriods(@PathVariable UUID id) {
        return ResponseEntity.ok(coefficientService.getTextPeriods(id));
    }

    @PostMapping("/{id}/text-periods")
    ResponseEntity<Void> changeTextValue(
            @PathVariable UUID id,
            @RequestBody TextPeriodChangeRequest req) {
        coefficientService.changeTextValue(id, req);
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/{id}/text-periods/{pid}/boundary")
    ResponseEntity<Void> editTextPeriodBoundary(
            @PathVariable UUID id,
            @PathVariable UUID pid,
            @RequestBody EditPeriodBoundaryRequest req) {
        coefficientService.editTextPeriodBoundary(pid, req);
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/{id}/text-periods/{pid}/value")
    ResponseEntity<Void> editTextPeriodValue(
            @PathVariable UUID id,
            @PathVariable UUID pid,
            @RequestBody EditTextPeriodValueRequest req) {
        coefficientService.editTextPeriodValue(pid, req);
        return ResponseEntity.noContent().build();
    }

    // -------------------------------------------------------------------------
    // Map/List endpoints
    // -------------------------------------------------------------------------

    @GetMapping("/{id}/map")
    ResponseEntity<List<MapEntryDto>> getMapEntries(@PathVariable UUID id) {
        return ResponseEntity.ok(coefficientService.getMapEntries(id));
    }

    @DeleteMapping("/{id}/map/{entryId}")
    ResponseEntity<Void> deleteMapEntry(@PathVariable UUID id, @PathVariable UUID entryId) {
        coefficientService.deleteMapEntry(id, entryId);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/{id}/map/{entryId}/periods/{pid}")
    ResponseEntity<Void> deleteMapPeriod(
            @PathVariable UUID id,
            @PathVariable UUID entryId,
            @PathVariable UUID pid) {
        coefficientService.deleteMapPeriod(id, entryId, pid);
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/{id}/map/{entryId}/periods/{pid}/boundary")
    ResponseEntity<Void> editMapPeriodBoundary(
            @PathVariable UUID id,
            @PathVariable UUID entryId,
            @PathVariable UUID pid,
            @RequestBody EditPeriodBoundaryRequest req) {
        coefficientService.editMapPeriodBoundary(entryId, pid, req);
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/{id}/map/{entryId}/periods/{pid}/values")
    ResponseEntity<Void> editMapPeriodValues(
            @PathVariable UUID id,
            @PathVariable UUID entryId,
            @PathVariable UUID pid,
            @RequestBody EditMapPeriodValuesRequest req) {
        coefficientService.editMapPeriodValues(pid, req);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/map/paste/preview")
    ResponseEntity<MapPasteDiffResponse> previewPaste(
            @PathVariable UUID id,
            @RequestBody MapPasteRequest req) {
        return ResponseEntity.ok(coefficientService.previewPaste(id, req));
    }

    @PostMapping("/{id}/map/paste/apply")
    ResponseEntity<Void> applyPaste(
            @PathVariable UUID id,
            @RequestBody MapPasteApplyRequest req) {
        coefficientService.applyPaste(id, req);
        return ResponseEntity.noContent().build();
    }

    // -------------------------------------------------------------------------
    // Share endpoint
    // -------------------------------------------------------------------------

    @PostMapping("/{id}/share")
    ResponseEntity<CoefficientDefinitionDto> shareToPackage(
            @PathVariable UUID id,
            @RequestBody ShareCoefficientRequest req) {
        return ResponseEntity.ok(coefficientService.shareToPackage(id, req));
    }
}
