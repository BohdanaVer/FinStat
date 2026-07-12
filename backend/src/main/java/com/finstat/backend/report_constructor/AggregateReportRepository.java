package com.finstat.backend.report_constructor;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

interface AggregateReportRepository extends JpaRepository<AggregateReport, UUID> {
}
