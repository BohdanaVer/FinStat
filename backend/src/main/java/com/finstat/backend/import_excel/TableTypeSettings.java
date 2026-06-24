package com.finstat.backend.import_excel;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "table_type_settings")
@Getter
@Setter
public class TableTypeSettings {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer tableTypeId;

    @Column(nullable = false)
    private String name;

    @Column(unique = true, nullable = false, length = 50)
    private String code;

    @Column(name = "header_row_index", nullable = false)
    private int headerRowIndex = 0;
}
