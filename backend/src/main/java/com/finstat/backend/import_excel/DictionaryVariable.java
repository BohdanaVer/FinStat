package com.finstat.backend.import_excel;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "dictionary_variables")
@Getter
@Setter
public class DictionaryVariable {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer id;

    @Column(name = "system_key", unique = true, nullable = false)
    private String systemKey;

    @Column(name = "short_name", nullable = false)
    private String shortName;

    @Column(name = "data_type", nullable = false)
    private String dataType;

    /** 'ADJUSTMENT', 'REPORT', or null = universal (visible in all contexts) */
    @Column(name = "table_type")
    private String tableType;
}
