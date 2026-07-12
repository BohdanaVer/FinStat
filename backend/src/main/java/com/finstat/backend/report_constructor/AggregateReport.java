package com.finstat.backend.report_constructor;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.UuidGenerator;

import java.time.LocalDateTime;
import java.util.UUID;

/** A pivot/aggregated report: rows are groups of {@link ReportTemplate} results, not individual cases. */
@Entity
@Table(name = "aggregate_reports")
@Getter
@Setter
class AggregateReport {

    @Id
    @UuidGenerator
    private UUID id;

    @Column(name = "name", nullable = false, length = 200)
    private String name;

    // The per-case report this aggregate is built on top of (calculated_report_rows).
    @Column(name = "source_template_id", nullable = false)
    private UUID sourceTemplateId;

    @Column(name = "created_at")
    private LocalDateTime createdAt;

    @PrePersist
    void prePersist() {
        if (createdAt == null) createdAt = LocalDateTime.now();
    }
}
