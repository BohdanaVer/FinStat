package com.finstat.backend.report_constructor;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

interface AggregateGroupKeyRepository extends JpaRepository<AggregateGroupKey, UUID> {

    List<AggregateGroupKey> findByAggregateReportIdOrderByKeyOrder(UUID aggregateReportId);

    @Modifying
    @Query("DELETE FROM AggregateGroupKey k WHERE k.aggregateReportId = :id")
    void deleteByAggregateReportId(@Param("id") UUID aggregateReportId);
}
