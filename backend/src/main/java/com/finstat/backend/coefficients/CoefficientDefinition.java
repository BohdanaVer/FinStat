package com.finstat.backend.coefficients;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.springframework.data.domain.Persistable;

import java.util.UUID;

@Entity
@Table(
    name = "coefficient_definitions",
    uniqueConstraints = @UniqueConstraint(columnNames = {"package_code", "internal_key"})
)
@Getter
@Setter
class CoefficientDefinition implements Persistable<UUID> {

    @Id
    private UUID id;

    @Transient
    private boolean isNew = true;

    @PrePersist
    void prePersist() {
        if (id == null)          id = UUID.randomUUID();
        if (internalKey == null) internalKey = id.toString();
        if (entryGroupId == null) entryGroupId = id;
    }

    @PostLoad
    void postLoad() { this.isNew = false; }

    @Column(name = "package_code", nullable = false, length = 20)
    private String packageCode;

    @Column(name = "internal_key", nullable = false, length = 100)
    private String internalKey;

    @Column(name = "display_name", nullable = false, length = 200)
    private String displayName;

    @Column(name = "coeff_type", nullable = false, length = 20)
    private String coeffType;

    @Column(name = "map_key_label", length = 100)
    private String mapKeyLabel;

    @Column(name = "map_value_labels", columnDefinition = "text[]")
    private String[] mapValueLabels;

    @Column(name = "is_deleted", nullable = false)
    private boolean isDeleted = false;

    @Column(name = "deleted_from", length = 7)
    private String deletedFrom;

    @Column(name = "entry_group_id", nullable = false)
    private UUID entryGroupId;
}
