package com.finstat.backend.import_excel;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

interface DictionaryVariableRepository extends JpaRepository<DictionaryVariable, Integer> {

    Optional<DictionaryVariable> findBySystemKey(String systemKey);

    List<DictionaryVariable> findByTableTypeIsNullOrTableTypeEquals(String tableType);
}
