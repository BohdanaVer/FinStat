package com.finstat.backend.report_constructor;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

interface AggregateColumnRepository extends JpaRepository<AggregateColumn, UUID> {

    List<AggregateColumn> findByAggregateReportIdOrderByColumnOrder(UUID aggregateReportId);

    @Query("SELECT COALESCE(MAX(c.columnOrder), -1) FROM AggregateColumn c WHERE c.aggregateReportId = :id")
    int findMaxColumnOrder(@Param("id") UUID aggregateReportId);

    @Modifying
    @Query("DELETE FROM AggregateColumn c WHERE c.aggregateReportId = :id")
    void deleteByAggregateReportId(@Param("id") UUID aggregateReportId);
}
