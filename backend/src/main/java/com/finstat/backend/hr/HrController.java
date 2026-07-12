package com.finstat.backend.hr;

import com.finstat.backend.hr.dto.*;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/hr")
@RequiredArgsConstructor
@PreAuthorize("hasRole('HR') or hasRole('ADMIN')")
class HrController {

    private final HrService service;

    // --- Відділення ---

    @GetMapping("/departments")
    List<DepartmentDto> getDepartments() {
        return service.getDepartments();
    }

    @PostMapping("/departments")
    @ResponseStatus(HttpStatus.CREATED)
    DepartmentDto createDepartment(@RequestBody CreateDepartmentRequest req) {
        return service.createDepartment(req);
    }

    @PutMapping("/departments/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void renameDepartment(@PathVariable UUID id, @RequestBody RenameDepartmentRequest req) {
        service.renameDepartment(id, req);
    }

    @DeleteMapping("/departments/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteDepartment(@PathVariable UUID id) {
        service.deleteDepartment(id);
    }

    @PutMapping("/departments/reorder")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void reorderDepartments(@RequestBody ReorderRequest req) {
        service.reorderDepartments(req);
    }

    @PutMapping("/departments/{id}/head")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void setDepartmentHead(@PathVariable UUID id, @RequestBody SetHeadRequest req) {
        service.setDepartmentHead(id, req);
    }

    // --- Лікарі ---

    @GetMapping("/doctors")
    DoctorsBoardDto getBoard(@RequestParam String month) {
        return service.getBoard(month);
    }

    @PostMapping("/doctors")
    @ResponseStatus(HttpStatus.CREATED)
    DoctorDto createDoctor(@RequestBody CreateDoctorRequest req) {
        return service.createDoctor(req);
    }

    @PutMapping("/doctors/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void updateDoctor(@PathVariable UUID id, @RequestBody UpdateDoctorRequest req) {
        service.updateDoctor(id, req);
    }

    @DeleteMapping("/doctors/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteDoctor(@PathVariable UUID id) {
        service.deleteDoctor(id);
    }

    @PutMapping("/doctors/reorder")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void reorderDoctors(@RequestBody ReorderRequest req) {
        service.reorderDoctors(req);
    }

    @PostMapping("/doctors/{id}/transfer")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void transferDoctor(@PathVariable UUID id, @RequestBody TransferDoctorRequest req) {
        service.transferDoctor(id, req);
    }

    // --- Професії лікаря (періоди) ---

    @GetMapping("/doctors/{id}/professions")
    List<DoctorProfessionPeriodDto> getDoctorProfessions(@PathVariable UUID id) {
        return service.getDoctorProfessions(id);
    }

    @PostMapping("/doctors/{id}/professions")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void assignProfession(@PathVariable UUID id, @RequestBody AssignProfessionRequest req) {
        service.assignProfession(id, req);
    }

    @PutMapping("/doctor-professions/{periodId}/dates")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void updateProfessionPeriodDates(@PathVariable UUID periodId, @RequestBody UpdateProfessionDatesRequest req) {
        service.updateProfessionPeriodDates(periodId, req);
    }

    @PutMapping("/doctor-professions/{periodId}/rate")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void editProfessionPeriodRate(@PathVariable UUID periodId, @RequestBody EditRateRequest req) {
        service.editProfessionPeriodRate(periodId, req);
    }

    @DeleteMapping("/doctor-professions/{periodId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteProfessionPeriod(@PathVariable UUID periodId) {
        service.deleteProfessionPeriod(periodId);
    }

    // --- Довідник професій ---

    @GetMapping("/professions")
    List<ProfessionDto> getProfessions() {
        return service.getProfessions();
    }

    @PostMapping("/professions")
    @ResponseStatus(HttpStatus.CREATED)
    ProfessionDto createProfession(@RequestBody CreateProfessionRequest req) {
        return service.createProfession(req);
    }

    @PutMapping("/professions/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void renameProfession(@PathVariable UUID id, @RequestBody RenameProfessionRequest req) {
        service.renameProfession(id, req);
    }

    @DeleteMapping("/professions/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteProfession(@PathVariable UUID id) {
        service.deleteProfession(id);
    }

    // --- Норми професії (періоди) ---

    @GetMapping("/professions/{id}/norms")
    List<NormPeriodDto> getNormPeriods(@PathVariable UUID id) {
        return service.getNormPeriods(id);
    }

    @PostMapping("/professions/{id}/norms")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void changeNorm(@PathVariable UUID id, @RequestBody NormChangeRequest req) {
        service.changeNorm(id, req);
    }

    @PutMapping("/profession-norms/{periodId}/boundary")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void editNormBoundary(@PathVariable UUID periodId, @RequestBody EditPeriodBoundaryRequest req) {
        service.editNormBoundary(periodId, req);
    }

    @DeleteMapping("/profession-norms/{periodId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteNormPeriod(@PathVariable UUID periodId) {
        service.deleteNormPeriod(periodId);
    }

    // --- Пропуски ---

    @GetMapping("/doctors/{id}/absences")
    List<AbsenceDto> getAbsences(@PathVariable UUID id) {
        return service.getAbsences(id);
    }

    @PostMapping("/doctors/{id}/absences")
    @ResponseStatus(HttpStatus.CREATED)
    AbsenceDto addAbsence(@PathVariable UUID id, @RequestBody SaveAbsenceRequest req) {
        return service.addAbsence(id, req);
    }

    @PutMapping("/absences/{absenceId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void updateAbsence(@PathVariable UUID absenceId, @RequestBody SaveAbsenceRequest req) {
        service.updateAbsence(absenceId, req);
    }

    @DeleteMapping("/absences/{absenceId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteAbsence(@PathVariable UUID absenceId) {
        service.deleteAbsence(absenceId);
    }

    // --- Обрахунок плану ---

    @GetMapping("/plan")
    PlanReportDto calculatePlan(@RequestParam String month) {
        return service.calculatePlan(month);
    }
}
