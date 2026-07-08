package com.finstat.backend.report_constructor;

import io.hypersistence.utils.hibernate.type.json.JsonBinaryType;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.Type;
import org.hibernate.annotations.UuidGenerator;

import java.util.Map;
import java.util.UUID;

@Entity
@Table(
    name = "remark_package_conditions",
    uniqueConstraints = @UniqueConstraint(columnNames = {"remark_id", "package_code"})
)
@Getter
@Setter
class RemarkPackageCondition {

    @Id
    @UuidGenerator
    private UUID id;

    @Column(name = "remark_id", nullable = false)
    private UUID remarkId;

    @Column(name = "package_code", nullable = false, length = 20)
    private String packageCode;

    @Column(name = "never_appears", nullable = false)
    private boolean neverAppears = false;

    @Column(name = "condition_expression", columnDefinition = "TEXT")
    private String conditionExpression;

    @Type(JsonBinaryType.class)
    @Column(name = "condition_ast", columnDefinition = "jsonb")
    private Map<String, Object> conditionAst;
}
