FROM dockerhub.azk8s.cn/library/openjdk:11-jre-slim

ENV PRESTO_VERSION=0.286
ENV PRESTO_HOME=/opt/presto
ENV PATH=$PATH:$PRESTO_HOME/bin

RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    net-tools \
    procps \
    python3 \
    python3-pip \
    && rm -rf /var/lib/apt/lists/* \
    && ln -sf /usr/bin/python3 /usr/bin/python

# Download full JDK 11 from Huawei Cloud mirror
RUN curl -fsSL \
    https://repo.huaweicloud.com/java/jdk/11.0.2+9/jdk-11.0.2_linux-x64_bin.tar.gz \
    -o /tmp/jdk11.tar.gz && \
    tar -xzf /tmp/jdk11.tar.gz -C /opt && \
    rm /tmp/jdk11.tar.gz && \
    rm -rf /usr/local/openjdk-11

ENV JAVA_HOME=/opt/jdk-11.0.2
ENV PATH=$JAVA_HOME/bin:$PATH

# Download PrestoDB Server from Maven Central
RUN curl -fsSL \
    https://repo1.maven.org/maven2/com/facebook/presto/presto-server/${PRESTO_VERSION}/presto-server-${PRESTO_VERSION}.tar.gz \
    -o /tmp/presto.tar.gz && \
    tar -xzf /tmp/presto.tar.gz -C /opt && \
    mv /opt/presto-server-${PRESTO_VERSION} ${PRESTO_HOME} && \
    rm /tmp/presto.tar.gz

# Create necessary directories
RUN mkdir -p ${PRESTO_HOME}/etc/catalog

# Copy config files
COPY config.properties jvm.config node.properties ${PRESTO_HOME}/etc/
COPY hive.properties ${PRESTO_HOME}/etc/catalog/

EXPOSE 8080

CMD ["/opt/presto/bin/launcher", "run"]
