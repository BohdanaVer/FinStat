package com.finstat.backend.import_excel;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

interface TableTypeSettingsRepository extends JpaRepository<TableTypeSettings, Integer> {

    Optional<TableTypeSettings> findByCode(String code);

    boolean existsByCode(String code);
}
