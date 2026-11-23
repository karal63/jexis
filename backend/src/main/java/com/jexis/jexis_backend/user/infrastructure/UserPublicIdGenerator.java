package com.jexis.jexis_backend.user.infrastructure;

import java.lang.annotation.Retention;
import java.lang.annotation.Target;
import java.util.EnumSet;
import java.util.Locale;

import com.jexis.jexis_backend.user.domain.entities.User;
import org.hibernate.annotations.ValueGenerationType;
import org.hibernate.boot.model.naming.Identifier;
import org.hibernate.boot.model.relational.Database;
import org.hibernate.boot.model.relational.ExportableProducer;
import org.hibernate.boot.model.relational.QualifiedNameParser;
import org.hibernate.boot.model.relational.SqlStringGenerationContext;
import org.hibernate.engine.spi.SharedSessionContractImplementor;
import org.hibernate.generator.BeforeExecutionGenerator;
import org.hibernate.generator.EventType;
import org.hibernate.id.Configurable;
import org.hibernate.id.enhanced.SequenceStructure;

import static java.lang.annotation.ElementType.FIELD;
import static java.lang.annotation.RetentionPolicy.RUNTIME;

public class UserPublicIdGenerator implements BeforeExecutionGenerator, ExportableProducer, Configurable {
    @Target(FIELD)
    @Retention(RUNTIME)
    @ValueGenerationType(generatedBy = UserPublicIdGenerator.class)
    public @interface GeneratedPublicId {}

    private final SequenceStructure sequence = new SequenceStructure(
            "orm", new QualifiedNameParser.NameParts(null, null, Identifier.toIdentifier("user_public_id_seq")),
            1, 1, Long.class);

    @Override
    public void registerExportables(Database database) {
        sequence.registerExportables(database);
    }

    @Override
    public void initialize(SqlStringGenerationContext context) {
        sequence.initialize(context);
    }

    @Override
    public EnumSet<EventType> getEventTypes() {
        return EnumSet.of(EventType.INSERT);
    }

    @Override
    public String generate(SharedSessionContractImplementor session, Object owner, Object currentValue, EventType eventType) {
        User user = (User) owner;
        String slug = (user.getFirstName() + "-" + user.getLastName())
                .toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("^-|-$", "");
        String prefix = slug.isEmpty() ? "user" : slug.substring(0, Math.min(slug.length(), 60));
        return prefix + "-" + sequence.buildCallback(session).getNextValue().makeValue();
    }
}
