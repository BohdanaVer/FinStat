package com.finstat.backend.import_excel;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

interface CaseAdjustmentRepository extends JpaRepository<CaseAdjustment, UUID> {
}
