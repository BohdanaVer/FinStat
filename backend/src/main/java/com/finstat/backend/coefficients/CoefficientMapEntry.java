package com.finstat.backend.coefficients;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.UuidGenerator;

import java.util.UUID;

@Entity
@Table(
    name = "coefficient_map_entries",
    uniqueConstraints = @UniqueConstraint(columnNames = {"entry_group_id", "map_key"})
)
@Getter
@Setter
class CoefficientMapEntry {

    @Id
    @UuidGenerator
    private UUID id;

    @Column(name = "entry_group_id", nullable = false)
    private UUID entryGroupId;

    @Column(name = "map_key", nullable = false, length = 200)
    private String mapKey;

    @Column(name = "is_deleted", nullable = false)
    private boolean isDeleted = false;

    @Column(name = "deleted_from", length = 7)
    private String deletedFrom;
}
