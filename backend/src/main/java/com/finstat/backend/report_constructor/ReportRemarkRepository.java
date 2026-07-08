package com.finstat.backend.report_constructor;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

interface ReportRemarkRepository extends JpaRepository<ReportRemark, UUID> {

    List<ReportRemark> findByTemplateIdOrderByDisplayOrder(UUID templateId);
}
