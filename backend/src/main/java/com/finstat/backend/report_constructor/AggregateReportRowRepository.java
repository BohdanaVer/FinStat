package com.finstat.backend.report_constructor;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

interface AggregateReportRowRepository extends JpaRepository<AggregateReportRow, UUID> {

    /** Inclusive (year,month) range as a single yyyy*100+mm key comparison — for the results grid. */
    @Query("SELECT r FROM AggregateReportRow r WHERE r.aggregateReportId = :id "
         + "AND (r.reportYear * 100 + r.reportMonth) BETWEEN :fromKey AND :toKey ORDER BY r.reportYear, r.reportMonth")
    List<AggregateReportRow> findByAggregateReportIdAndReportPeriodBetween(
            @Param("id") UUID aggregateReportId, @Param("fromKey") int fromKey, @Param("toKey") int toKey);

    @Modifying
    @Query("DELETE FROM AggregateReportRow r WHERE r.aggregateReportId = :id AND r.reportYear = :year AND r.reportMonth = :month")
    void deleteByAggregateReportIdAndReportYearAndReportMonth(
            @Param("id") UUID aggregateReportId, @Param("year") int year, @Param("month") int month);

    @Modifying
    @Query("DELETE FROM AggregateReportRow r WHERE r.aggregateReportId = :id")
    void deleteByAggregateReportId(@Param("id") UUID aggregateReportId);
}
