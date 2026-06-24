package com.finstat.backend.import_excel;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.util.UUID;

@Entity
@Table(name = "calculated_results")
@Getter
@Setter
public class CalculatedResult {

    @Id
    private UUID caseId;

    @OneToOne(fetch = FetchType.LAZY)
    @MapsId
    @JoinColumn(name = "case_id")
    private MedicalCase medicalCase;

    @Column(name = "calculated_amount", precision = 15, scale = 2)
    private BigDecimal calculatedAmount;

    @Column(name = "remarks", columnDefinition = "text[]")
    private String[] remarks;
}
