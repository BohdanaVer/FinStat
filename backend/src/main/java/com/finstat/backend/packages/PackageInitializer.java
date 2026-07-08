package com.finstat.backend.packages;

import lombok.RequiredArgsConstructor;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@RequiredArgsConstructor
class PackageInitializer implements ApplicationRunner {

    private final MedicalPackageRepository repo;

    private static final String[] DEFAULT_CODES = {"3", "4", "8", "25", "47", "53"};

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        for (String code : DEFAULT_CODES) {
            if (!repo.existsByCode(code)) {
                MedicalPackage pkg = new MedicalPackage();
                pkg.setCode(code);
                repo.save(pkg);
            }
        }
    }
}
