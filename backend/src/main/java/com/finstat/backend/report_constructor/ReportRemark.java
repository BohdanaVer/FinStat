package com.finstat.backend.report_constructor;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.UuidGenerator;

import java.util.UUID;

@Entity
@Table(name = "report_remarks")
@Getter
@Setter
class ReportRemark {

    @Id
    @UuidGenerator
    private UUID id;

    @Column(name = "template_id", nullable = false)
    private UUID templateId;

    @Column(nullable = false, length = 500)
    private String name;

    @Column(name = "display_order")
    private Integer displayOrder;
}
