package com.finstat.backend.report_constructor;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

interface CalculatedReportRowRepository extends JpaRepository<CalculatedReportRow, UUID> {

    Optional<CalculatedReportRow> findByTemplateIdAndMedicalCaseIdAndReportYearAndReportMonth(
            UUID templateId, UUID medicalCaseId, int year, int month);

    Page<CalculatedReportRow> findByTemplateIdAndReportYearAndReportMonth(
            UUID templateId, int year, int month, Pageable pageable);

    // Unpaged — used by the aggregate report engine, which needs every per-case row to group them.
    List<CalculatedReportRow> findByTemplateIdAndReportYearAndReportMonth(UUID templateId, int year, int month);

    /** Inclusive (year,month) range as a single yyyy*100+mm key comparison — for the results grid. */
    @Query("SELECT r FROM CalculatedReportRow r WHERE r.templateId = :tid "
         + "AND (r.reportYear * 100 + r.reportMonth) BETWEEN :fromKey AND :toKey ORDER BY r.reportYear, r.reportMonth")
    List<CalculatedReportRow> findByTemplateIdAndReportPeriodBetween(
            @Param("tid") UUID tid, @Param("fromKey") int fromKey, @Param("toKey") int toKey);

    @Modifying(clearAutomatically = true)
    @Query("DELETE FROM CalculatedReportRow r WHERE r.templateId = :tid AND r.reportYear = :year AND r.reportMonth = :month")
    void deleteByTemplateIdAndReportYearAndReportMonth(@Param("tid") UUID tid, @Param("year") int year, @Param("month") int month);
}
