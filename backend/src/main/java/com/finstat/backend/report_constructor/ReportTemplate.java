package com.finstat.backend.report_constructor;

import io.hypersistence.utils.hibernate.type.json.JsonBinaryType;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.Type;
import org.hibernate.annotations.UuidGenerator;

import java.time.LocalDateTime;
import java.util.Map;
import java.util.UUID;

@Entity
@Table(name = "report_templates")
@Getter
@Setter
class ReportTemplate {

    @Id
    @UuidGenerator
    private UUID id;

    @Column(nullable = false, length = 200)
    private String name;

    @Column(name = "is_main", nullable = false)
    private boolean isMain = false;

    @Column(name = "created_at")
    private LocalDateTime createdAt;

    @Column(name = "row_filter_expr", columnDefinition = "TEXT")
    private String rowFilterExpr;

    @Type(JsonBinaryType.class)
    @Column(name = "row_filter_ast", columnDefinition = "jsonb")
    private Map<String, Object> rowFilterAst;

    @PrePersist
    void prePersist() {
        if (createdAt == null) {
            createdAt = LocalDateTime.now();
        }
    }
}
